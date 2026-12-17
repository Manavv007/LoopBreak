function retryDelay(response) {
  const header = response.headers?.get('Retry-After');
  if (!header) return response.status === 429 ? Infinity : 500;
  const delay = /^\d+$/.test(header) ? Number(header) * 1000 : Date.parse(header) - Date.now();
  return Number.isFinite(delay) ? Math.max(0, delay) : Infinity;
}

async function readIssue(request, key, current) {
  const path = '/rest/api/3/issue/' + encodeURIComponent(key) + '?fields=summary,issuelinks';
  let response = await request(path);
  if (response.status === 429 || response.status >= 500) {
    const delay = retryDelay(response);
    if (delay <= 2000 && current()) {
      await new Promise(resolve => setTimeout(resolve, delay));
      if (current()) response = await request(path);
    }
  }
  return response;
}

export async function scanJira(requestJira, rootKey, current = () => true) {
  const nodes = new Map();
  const edges = new Map();
  const gaps = new Set();
  const queue = [{ key: rootKey, depth: 0 }];
  const aliases = new Map();
  const scheduled = new Set([rootKey]);

  for (const { key, depth } of queue) {
    if (!current()) break;
    let issue;
    try {
      const response = await readIssue(requestJira, key, current);
      if (!current()) break;
      if (response.status === 429) {
        if (key === rootKey) throw new Error('rate-limit');
        gaps.add('Jira limited requests. Wait before refreshing this partial scan.');
        break;
      }
      if (!response.ok) throw new Error('Jira issue is unavailable');
      issue = await response.json();
      if (!issue?.key || typeof issue.fields?.summary !== 'string') throw new Error('Invalid issue');
    } catch (error) {
      if (key === rootKey) throw new Error('Could not load the current Jira issue', { cause: error });
      gaps.add('One or more linked issues could not be read.');
      continue;
    }

    aliases.set(key, issue.key);
    scheduled.add(issue.key);
    nodes.set(issue.key, { id: issue.key, label: issue.fields.summary });
    const links = issue.fields.issuelinks;
    if (!Array.isArray(links)) {
      gaps.add('Jira did not return links for one or more issues.');
      continue;
    }

    for (const link of links) {
      if (link.type?.outward?.toLowerCase() !== 'blocks' ||
          link.type?.inward?.toLowerCase() !== 'is blocked by') continue;
      const other = link.outwardIssue?.key ?? link.inwardIssue?.key;
      if (!other || !link.id) {
        gaps.add('A blocking link was missing a visible endpoint or ID.');
        continue;
      }

      edges.set(String(link.id), {
        id: String(link.id),
        from: link.outwardIssue ? issue.key : other,
        to: link.outwardIssue ? other : issue.key,
      });

      if (scheduled.has(other)) continue;
      if (depth >= 4 || scheduled.size >= 20) {
        gaps.add('The scan reached its issue or hop limit.');
        continue;
      }
      scheduled.add(other);
      queue.push({ key: other, depth: depth + 1 });
    }
  }

  for (const edge of edges.values()) {
    edge.from = aliases.get(edge.from) ?? edge.from;
    edge.to = aliases.get(edge.to) ?? edge.to;
  }
  return {
    nodes: [...nodes.values()],
    edges: [...edges.values()].filter(({ from, to }) => nodes.has(from) && nodes.has(to)),
    gaps: [...gaps],
  };
}
