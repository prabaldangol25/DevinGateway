const https = require('https');

const API_KEY = process.env.LINEAR_API_KEY;
const PROJECT_ID = 'e26e9544-9267-441e-bfbe-ab4d20320d74';

function linearRequest(body) {
  return new Promise((resolve, reject) => {
    const data = JSON.stringify(body);
    const options = {
      hostname: 'api.linear.app',
      path: '/graphql',
      method: 'POST',
      headers: {
        'Authorization': API_KEY,
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(data)
      }
    };
    const req = https.request(options, res => {
      let body = '';
      res.on('data', chunk => body += chunk);
      res.on('end', () => resolve(JSON.parse(body)));
    });
    req.on('error', reject);
    req.write(data);
    req.end();
  });
}

async function fetchAllIssues() {
  const result = await linearRequest({
    query: `query {
      project(id: "${PROJECT_ID}") {
        issues(first: 100) {
          nodes {
            id
            identifier
            title
          }
        }
      }
    }`
  });
  return result.data.project.issues.nodes;
}

async function updateIssueDates(id, dueDate) {
  return linearRequest({
    query: `mutation UpdateIssue($id: String!, $input: IssueUpdateInput!) {
      issueUpdate(id: $id, input: $input) {
        success
        issue { id identifier title dueDate }
      }
    }`,
    variables: {
      id,
      input: { dueDate }
    }
  });
}

// Timeline starting May 1 2026
// Phase 1 (Input Layer, ~10 issues):      May 1  - May 12
// Phase 2 (Vision & Parsing, ~8 issues):  May 12 - May 26
// Phase 3 (Query Interface, ~7 issues):   May 26 - Jun 9
// Phase 4 (Response Layer, ~7 issues):    Jun 9  - Jun 23
// Phase 5 (Agent Loop, ~7 issues):        Jun 23 - Jul 7
// Phase 6 (Infrastructure, ~7 issues):    Jul 7  - Jul 21
// Phase 7 (Web Interface, ~12 issues):    Jul 21 - Aug 18

function getPhaseDeadline(identifier) {
  const num = parseInt(identifier.replace(/\D/g, ''), 10);
  if (num >= 10 && num <= 21)  return '2026-05-12'; // Phase 1
  if (num >= 38 && num <= 45)  return '2026-05-26'; // Phase 2
  if (num >= 46 && num <= 52)  return '2026-06-09'; // Phase 3
  if (num >= 53 && num <= 59)  return '2026-06-23'; // Phase 4
  if (num >= 60 && num <= 66)  return '2026-07-07'; // Phase 5
  if (num >= 67 && num <= 73)  return '2026-07-21'; // Phase 6
  if (num >= 74 && num <= 85)  return '2026-08-18'; // Phase 7
  return '2026-08-18'; // fallback
}

async function main() {
  console.log('Fetching all project issues...');
  const issues = await fetchAllIssues();
  console.log(`Found ${issues.length} issues. Updating due dates to 2026 timeline...\n`);

  for (const issue of issues) {
    const dueDate = getPhaseDeadline(issue.identifier);
    const result = await updateIssueDates(issue.id, dueDate);
    if (result.data && result.data.issueUpdate && result.data.issueUpdate.success) {
      console.log(`Updated ${issue.identifier}: ${issue.title} → due ${dueDate}`);
    } else {
      console.error(`Failed ${issue.identifier}:`, JSON.stringify(result));
    }
    await new Promise(r => setTimeout(r, 200));
  }
  console.log('\nAll dates updated to 2026 timeline!');
}

main().catch(console.error);
