const https = require('https');

const API_KEY = process.env.LINEAR_API_KEY;
const TEAM_ID = '607834ed-b3e7-4609-9930-cb1f584ee6d8';
const PROJECT_ID = 'e26e9544-9267-441e-bfbe-ab4d20320d74';
const STATE_ID = '9fdbfb6c-883d-4dd5-a44b-d9d3f8196254'; // Backlog

const issues = [
  {
    title: '[P7] Web UI — Project scaffolding (React + Vite + Tailwind)',
    description: '## Goal\nBootstrap the web application that will serve as the primary user interface for the CAD Interpreter Agent.\n\n## Tasks\n- Initialize React + Vite project in `web/` directory\n- Add Tailwind CSS for styling\n- Add React Router for navigation\n- Set up environment variable handling (`VITE_API_URL`)\n- Create base layout: sidebar + main canvas area\n- Add loading/error boundary components\n\n## Acceptance Criteria\n- `npm run dev` starts a working dev server\n- Base layout renders with no errors\n- Tailwind classes apply correctly',
    priority: 1
  },
  {
    title: '[P7] Web UI — Drag-and-drop file upload (PNG, PDF, DXF)',
    description: '## Goal\nAllow users to upload CAD files without any technical knowledge.\n\n## Tasks\n- Build a drag-and-drop upload zone with visual feedback\n- Accept file types: `.png`, `.jpg`, `.pdf`, `.dxf`\n- Show file size and type validation errors inline\n- Upload to backend `/api/upload` endpoint via multipart form\n- Display upload progress bar\n- On success, navigate to the viewer with the document ID\n\n## Acceptance Criteria\n- User can drag a file and see it upload\n- Invalid file types are rejected with a friendly message\n- Upload progress is visible',
    priority: 1
  },
  {
    title: '[P7] Web UI — CAD image viewer with zoom and pan',
    description: '## Goal\nDisplay the rendered CAD layout so users can navigate it without CAD software.\n\n## Tasks\n- Render the CAD image (PNG from backend conversion) in a canvas or img element with overflow\n- Implement pinch-to-zoom and scroll-to-zoom\n- Implement click-and-drag pan\n- Add zoom-in / zoom-out buttons and a "fit to screen" button\n- Show a minimap thumbnail for orientation on large drawings\n\n## Acceptance Criteria\n- User can zoom from 10% to 500%\n- Pan works with mouse drag and touch\n- Fit-to-screen always shows the full drawing',
    priority: 1
  },
  {
    title: '[P7] Web UI — Point-and-click interaction layer',
    description: '## Goal\nLet users click or draw on the CAD image to specify exactly what they are asking about.\n\n## Tasks\n- Overlay a transparent SVG/canvas on top of the image viewer\n- On click: drop a pin at the clicked coordinate, capture (x,y) as percentage of image\n- On drag: draw a rectangle selection to highlight a region\n- Show a tooltip/popover near the pin: "What would you like to know about this area?"\n- Send the (x,y) or bounding box coordinates along with the user question to the backend\n\n## Acceptance Criteria\n- Click drops a visible pin\n- Rectangle drag creates a highlight box\n- Coordinates are passed correctly to the Q&A endpoint',
    priority: 1
  },
  {
    title: '[P7] Web UI — Annotation overlay renderer',
    description: '## Goal\nRender AI-generated annotations (arrows, highlights, labels) on top of the CAD image to visually answer questions.\n\n## Tasks\n- Accept annotation data from the backend: { type: "arrow"|"box"|"label", coords, text, color }\n- Draw arrows, bounding boxes, and text labels using SVG overlay\n- Animate new annotations appearing (fade-in)\n- Allow toggling annotations on/off per answer\n- Export annotated image as PNG (download button)\n\n## Acceptance Criteria\n- Backend annotations render correctly on the image\n- Toggle works per annotation\n- Download produces a correct PNG',
    priority: 2
  },
  {
    title: '[P7] Web UI — Q&A chat sidebar',
    description: '## Goal\nProvide a conversational interface so users can ask plain-English questions about the loaded CAD drawing.\n\n## Tasks\n- Build a chat sidebar with message history (user messages + AI responses)\n- Input field with send button and Enter-to-send\n- Show "Thinking..." spinner while waiting for AI response\n- Link each AI response to any annotations it added to the canvas\n- Support follow-up questions within the same session\n- Show referenced coordinates/areas in response cards\n\n## Acceptance Criteria\n- Messages appear instantly on send\n- AI response renders with any annotations highlighted\n- Clicking a response highlights the relevant area on canvas',
    priority: 1
  },
  {
    title: '[P7] Web UI — Session management and document history',
    description: '## Goal\nLet users return to a previous CAD document and continue the conversation where they left off.\n\n## Tasks\n- Store session data in localStorage: document ID, file name, conversation history\n- Show a "Recent Documents" panel on the home screen\n- Allow resuming a session by clicking a recent document\n- Add "New Session" button to clear and start fresh\n- Optionally persist sessions to the backend (server-side store)\n\n## Acceptance Criteria\n- Refreshing the page restores the last session\n- Recent documents list shows last 5 uploads\n- New Session clears all state',
    priority: 2
  },
  {
    title: '[P7] Web UI — REST API bridge (frontend to backend agent)',
    description: '## Goal\nConnect the web UI to the existing Python/Node backend that runs the CAD Interpreter Agent.\n\n## Tasks\n- Define REST API contract:\n  - POST /api/upload — upload file, returns { documentId, imageUrl }\n  - POST /api/ask — send question + optional coordinates, returns { answer, annotations }\n  - GET /api/session/:id — retrieve conversation history\n- Implement API client module in the frontend (src/api/client.js)\n- Add request/response error handling with user-facing error toasts\n- Document the API in docs/api.md\n\n## Acceptance Criteria\n- All endpoints return documented schemas\n- Frontend handles 4xx/5xx errors gracefully\n- API client is tested with mock data',
    priority: 1
  },
  {
    title: '[P7] Web UI — Real-time response streaming (SSE)',
    description: '## Goal\nStream AI responses token-by-token so the user sees the answer appear progressively rather than waiting.\n\n## Tasks\n- Implement Server-Sent Events (SSE) endpoint on the backend: GET /api/ask/stream\n- Update frontend to consume the SSE stream and append tokens to the chat bubble\n- Show a blinking cursor while streaming\n- Handle stream errors and reconnect once\n- Gracefully fall back to polling if SSE is not supported\n\n## Acceptance Criteria\n- Text appears progressively, not all at once\n- Stream errors show a retry message\n- Works in Chrome, Firefox, and Safari',
    priority: 2
  },
  {
    title: '[P7] Web UI — Mobile-responsive layout',
    description: '## Goal\nEnsure the interface works on tablets and phones, since many field workers use mobile devices to view drawings.\n\n## Tasks\n- Make the chat sidebar collapsible on small screens (drawer pattern)\n- Touch-friendly controls: larger tap targets, swipe to open/close sidebar\n- Pinch-to-zoom works on mobile browsers\n- File upload works via mobile camera or file browser\n- Test on iOS Safari and Android Chrome\n\n## Acceptance Criteria\n- Layout works at 375px (iPhone SE) up to 1440px (desktop)\n- No horizontal scrollbar on any screen size\n- Touch gestures work for zoom/pan',
    priority: 3
  },
  {
    title: '[P7] Web UI — Basic authentication (protect the interface)',
    description: '## Goal\nPrevent unauthorized access to the CAD Interpreter Agent web interface.\n\n## Tasks\n- Add a simple login page (username + password)\n- Use JWT tokens stored in httpOnly cookies\n- Backend: POST /api/auth/login and POST /api/auth/logout\n- Protect all API routes with JWT middleware\n- Auto-redirect to login if session expires\n- Option to disable auth via env var for local dev\n\n## Acceptance Criteria\n- Unauthenticated users are redirected to login\n- JWT expires after 8 hours\n- Auth can be disabled with AUTH_ENABLED=false',
    priority: 2
  },
  {
    title: '[P7] Web UI — Docker + deployment configuration',
    description: '## Goal\nMake the web interface easy to deploy alongside the existing backend.\n\n## Tasks\n- Add web/Dockerfile for the React build\n- Update docker-compose.yml to include the web service\n- Configure Nginx as a reverse proxy: /api/* goes to backend, /* goes to React app\n- Add VITE_API_URL build arg for different environments\n- Document deployment steps in docs/deploy.md\n- Add GitHub Actions job to build and push Docker image\n\n## Acceptance Criteria\n- docker-compose up starts both backend and frontend\n- Web UI is accessible at http://localhost:3000\n- API calls proxy correctly through Nginx',
    priority: 2
  }
];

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

async function createIssue(issue) {
  return linearRequest({
    query: `mutation CreateIssue($input: IssueCreateInput!) {
      issueCreate(input: $input) {
        success
        issue { id identifier title }
      }
    }`,
    variables: {
      input: {
        title: issue.title,
        description: issue.description,
        teamId: TEAM_ID,
        projectId: PROJECT_ID,
        stateId: STATE_ID,
        priority: issue.priority
      }
    }
  });
}

async function main() {
  console.log('Creating ' + issues.length + ' Web Interface issues in Linear...\n');
  for (const issue of issues) {
    const result = await createIssue(issue);
    if (result.data && result.data.issueCreate && result.data.issueCreate.success) {
      const i = result.data.issueCreate.issue;
      console.log('Created ' + i.identifier + ': ' + i.title);
    } else {
      console.error('Failed:', JSON.stringify(result));
    }
    await new Promise(r => setTimeout(r, 300));
  }
  console.log('\nDone!');
}

main().catch(console.error);
