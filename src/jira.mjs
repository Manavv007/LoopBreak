const batchSize = 3;
const maxDepth = 4;
const maxIssues = 20;

export class ScanError extends Error {}

function retryDelay(response) {
  const header = response.headers?.get('Retry-After');
  if (!header) return response.status === 429 ? Infinity : 500;
  const delay = /^\d+$/.test(header) ? Number(header) * 1000 : Date.parse(header) - Date.now();
  return Number.isFinite(delay) ? Math.max(0, delay) : Infinity;
}

async function readIssue(request, key, current, deadline) {
  const path = '/rest/api/3/issue/' + encodeURIComponent(key) + '?fields=summary,issuelinks';
  let response = await request(path);
  if (response.status === 429 || response.status >= 500) {
    const delay = retryDelay(response);
    if (delay <= 2000 && Date.now() + delay < deadline && current()) {
      await new Promise(resolve => setTimeout(resolve, delay));
      if (current() && Date.now() < deadline) response = await request(path);
    }
  }
  if (response.status === 429) return {kind:'limited'};
  if ([401,403,404].includes(response.status)) return {kind:'restricted'};
  if (!response.ok) return {kind:'failed'};
  const issue = await response.json();
  if (typeof issue?.key !== 'string' || !issue.key || typeof issue.fields?.summary !== 'string') {
    return {kind:'failed'};
  }
  return {kind:'success', issue};
}

// A Bridge call can outlive the panel. Late results never mutate a scan.
async function boundedRead(request, key, current, deadline) {
  let timer;
  try {
    const timeout = new Promise(resolve => {
      timer = setTimeout(() => resolve({kind:'timeout'}), Math.max(0, deadline - Date.now()));
    });
    return await Promise.race([readIssue(request, key, current, deadline), timeout]);
  } catch {
    return {kind:'failed'};
  } finally {
    clearTimeout(timer);
  }
}

function blockingLink(link, key, gaps) {
  const outward = link?.type?.outward;
  const inward = link?.type?.inward;
  if (typeof outward !== 'string' || typeof inward !== 'string') {
    gaps.add('A relationship had incomplete direction information.');
    return;
  }
  if (outward.toLowerCase() !== 'blocks' || inward.toLowerCase() !== 'is blocked by') return;
  const other = link.outwardIssue?.key ?? link.inwardIssue?.key;
  if (typeof other !== 'string' || !other || !link.id || (link.inwardIssue && link.outwardIssue)) {
    gaps.add('A blocking link had an ambiguous direction or missing endpoint.');
    return;
  }
  return {
    id: String(link.id), other,
    from: link.outwardIssue ? key : other,
    to: link.outwardIssue ? other : key,
  };
}

const rootErrors = {
  timeout: 'Jira took too long to respond. Refresh Jira to retry.',
  limited: 'Jira limited requests. Wait before refreshing.',
  restricted: 'This issue is unavailable. Check that you can view it in Jira.',
  failed: 'Could not load this Jira issue. Refresh Jira to retry.',
};

export async function scanJira(requestJira, rootKey, current = () => true, budgetMs = 15000) {
  const deadline = Date.now() + budgetMs;
  const nodes = new Map();
  const observations = [];
  const gaps = new Set();
  const aliases = new Map();
  const scheduled = new Set([rootKey]);
  let level = [rootKey];
  let stopped = false;

  for (let depth = 0; level.length && !stopped; depth++) {
    const next = [];
    for (let i = 0; i < level.length && !stopped && current(); i += batchSize) {
      const batch = level.slice(i, i + batchSize);
      if (Date.now() >= deadline) {
        if (!depth) throw new ScanError(rootErrors.timeout);
        gaps.add('Scan time limit reached. Some linked issues were skipped.');
        break;
      }
      // Consume responses in discovery order, even if a later request finishes first.
      const results = await Promise.all(batch.map(key => boundedRead(requestJira, key, current, deadline)));
      if (!current()) break;
      for (const [index, result] of results.entries()) {
        if (result.kind !== 'success') {
          if (!depth) throw new ScanError(rootErrors[result.kind]);
          if (result.kind === 'limited' || result.kind === 'timeout') {
            gaps.add(rootErrors[result.kind]);
            stopped = true;
          } else {
            gaps.add('One or more linked issues could not be read.');
          }
          continue;
        }
        const {key, fields} = result.issue;
        aliases.set(batch[index], key);
        nodes.set(key, {id:key, label:fields.summary});
        if (!Array.isArray(fields.issuelinks)) {
          gaps.add('Jira did not return links for one or more issues.');
          continue;
        }
        for (const raw of fields.issuelinks) {
          const link = blockingLink(raw, key, gaps);
          if (!link) continue;
          observations.push(link);
          if (scheduled.has(link.other) || nodes.has(link.other)) continue;
          if (depth >= maxDepth || scheduled.size >= maxIssues) {
            gaps.add('The scan reached its issue or hop limit.');
            continue;
          }
          scheduled.add(link.other);
          next.push(link.other);
        }
      }
    }
    level = next;
  }

  const edges = new Map();
  for (const link of observations) {
    const from = aliases.get(link.from) ?? link.from;
    const to = aliases.get(link.to) ?? link.to;
    if (!nodes.has(from) || !nodes.has(to)) continue;
    const prior = edges.get(link.id);
    if (edges.has(link.id) && (prior?.from !== from || prior?.to !== to)) {
      gaps.add('Conflicting directions were returned for a link. Refresh to verify it.');
      edges.set(link.id, null);
    } else {
      edges.set(link.id, {id:link.id, from, to});
    }
  }
  return {nodes:[...nodes.values()], edges:[...edges.values()].filter(Boolean), gaps:[...gaps]};
}
