const https = require('https');

const API_KEY = process.env.LINEAR_API_KEY;

function gql(query, variables = {}) {
  return new Promise((resolve, reject) => {
    const body = JSON.stringify({ query, variables });
    const req = https.request({
      hostname: 'api.linear.app',
      path: '/graphql',
      method: 'POST',
      headers: {
        'Authorization': API_KEY,
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(body),
      },
    }, res => {
      let data = '';
      res.on('data', d => data += d);
      res.on('end', () => resolve(JSON.parse(data)));
    });
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

async function main() {
  // Get all issues
  const result = await gql(`
    query {
      issues(first: 100) {
        nodes { id identifier title description }
      }
    }
  `);

  const issues = result.data.issues.nodes;
  console.log(`Found ${issues.length} issues`);

  const replacements = [
    [/GPT-4o\s*\/?\s*Claude\s*Vision/gi, 'Devin AI'],
    [/GPT-4o/gi, 'Devin AI'],
    [/Claude Vision/gi, 'Devin AI'],
    [/OpenAI API/gi, 'Devin gateway'],
    [/Anthropic API/gi, 'Devin gateway'],
    [/vision API/gi, 'Devin AI'],
    [/OPENAI_API_KEY/g, 'DEVIN_SESSION (gateway)'],
    [/ANTHROPIC_API_KEY/g, 'DEVIN_SESSION (gateway)'],
    [/openai/gi, 'devin'],
    [/anthropic/gi, 'devin'],
  ];

  let updated = 0;
  for (const issue of issues) {
    let desc = issue.description || '';
    let changed = false;
    for (const [pattern, replacement] of replacements) {
      const newDesc = desc.replace(pattern, replacement);
      if (newDesc !== desc) { desc = newDesc; changed = true; }
    }
    if (changed) {
      await gql(`
        mutation UpdateIssue($id: String!, $description: String!) {
          issueUpdate(id: $id, input: { description: $description }) { success }
        }
      `, { id: issue.id, description: desc });
      console.log(`Updated ${issue.identifier}: ${issue.title}`);
      updated++;
    }
  }
  console.log(`\nDone — ${updated} issues updated to Devin AI architecture`);
}

main().catch(console.error);
