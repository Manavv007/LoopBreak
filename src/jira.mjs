export async function scanJira(requestJira, rootKey, current = () => true) {
  const nodes = new Map();
  const edges = new Map();
  const gaps = new Set();
  const queue = [{ key: rootKey, depth: 0 }];
  const scheduled = new Set([rootKey]);

  for (const { key, depth } of queue) {
    if (!current()) break;
    let issue;
    try {
      const response = await requestJira(
        '/rest/api/3/issue/' + encodeURIComponent(key) + '?fields=summary,issuelinks',
      );
      if (!response.ok) throw new Error('Jira issue is unavailable');
      issue = await response.json();
    } catch (error) {
      if (key === rootKey) throw new Error('Could not load the current Jira issue', { cause: error });
      gaps.add('One or more linked issues could not be read.');
      continue;
    }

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

  return {
    nodes: [...nodes.values()],
    edges: [...edges.values()].filter(({ from, to }) => nodes.has(from) && nodes.has(to)),
    gaps: [...gaps],
  };
}
