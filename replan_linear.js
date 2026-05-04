const https = require('https');
const API_KEY = process.env.LINEAR_API_KEY;
const TEAM_ID = '607834ed-b3e7-4609-9930-cb1f584ee6d8';
const PROJECT_ID = 'e26e9544-9267-441e-bfbe-ab4d20320d74';
const STATE_ID = '9fdbfb6c-883d-4dd5-a44b-d9d3f8196254';

const DATES = {P1:'2026-06-01',P2:'2026-06-29',P3:'2026-07-27',P4:'2026-08-10',P5:'2026-08-24',P6:'2026-09-07',P7:'2026-10-06'};

const ISSUE_MAP = [
  {id:'08c397be-6e33-4eba-aea5-5ce3e8cd27c6',phase:'P1',label:'CAD-5'},
  {id:'4ff1d602-a43e-44d4-89c2-b9e68f361ef5',phase:'P1',label:'CAD-6'},
  {id:'753f8bad-8250-4445-933e-f83138e86f6b',phase:'P1',label:'CAD-7'},
  {id:'08a0591c-1a1b-456a-b792-3fbc2714f975',phase:'P1',label:'CAD-8'},
  {id:'b87d3c7f-b5be-49de-8889-bb753ab45dbe',phase:'P1',label:'CAD-9'},
  {id:'dfe15c47-7cc2-4a0d-ad63-abfd9e36021f',phase:'P1',label:'CAD-10'},
  {id:'c7b6742b-a19a-48f4-9ddb-c12fbb8b8b21',phase:'P1',label:'CAD-11'},
  {id:'dc223f46-24bc-47df-8ac0-2384cce32b66',phase:'P1',label:'CAD-13'},
  {id:'b89aecf3-5f17-41ff-af78-a940fc9b02eb',phase:'P1',label:'CAD-15'},
  {id:'9e71a97d-6101-4b8f-9c0e-4b91c64a564c',phase:'P1',label:'CAD-17'},
  {id:'a59a2bc8-491b-420c-a14d-991754b1fcd4',phase:'P1',label:'CAD-19'},
  {id:'61a6121e-cb5d-43f5-839a-cdcf65f6ef55',phase:'P1',label:'CAD-21'},
  {id:'e77e488a-6d21-49e8-970e-5f912613b8e1',phase:'P2',label:'CAD-12'},
  {id:'39105e5b-bcdc-40ba-a5f7-220ba908e45c',phase:'P2',label:'CAD-14'},
  {id:'0a2d03ef-8bd2-47ba-9a13-60587d5e1319',phase:'P2',label:'CAD-16'},
  {id:'9bfde034-efef-41d0-ae03-50a5d58f05d2',phase:'P2',label:'CAD-18'},
  {id:'b778f02e-0911-4625-a6dd-3a9c18d539b7',phase:'P2',label:'CAD-20'},
  {id:'f49ee9cb-f21c-49db-9600-03cc589a0829',phase:'P2',label:'CAD-38'},
  {id:'9cd8aa0e-63d3-4e44-99e9-fc40be5f88bf',phase:'P2',label:'CAD-39'},
  {id:'0c912671-0ad0-4e3c-be14-c0c5f0c6c209',phase:'P2',label:'CAD-40'},
  {id:'86041601-ece7-4cab-97d6-3705178eb3d6',phase:'P2',label:'CAD-41'},
  {id:'930618eb-3ed0-4bc8-afc4-27362cf8ac1d',phase:'P2',label:'CAD-42'},
  {id:'c4eefda3-e3e5-43ec-9350-7c66f5e6e054',phase:'P2',label:'CAD-43'},
  {id:'386130e8-af79-48d4-9464-05f148da66b2',phase:'P2',label:'CAD-44'},
  {id:'f7937b9b-1308-4889-b175-5c83fe229b1b',phase:'P2',label:'CAD-45'},
  {id:'a7c8184a-c898-4941-b69b-a5e58a5aaa2e',phase:'P3',label:'CAD-22'},
  {id:'20ad522a-01c6-4c2a-be24-5f585278b0a0',phase:'P3',label:'CAD-23'},
  {id:'dd2b9474-9012-4e7b-9e67-397bd3e0f212',phase:'P3',label:'CAD-24'},
  {id:'3d42b145-9867-467d-9993-4983505da1d6',phase:'P3',label:'CAD-25'},
  {id:'0e849414-efde-4fc3-8c9d-28898b58d5d2',phase:'P3',label:'CAD-26'},
  {id:'bf3007ca-9824-4a32-9b23-3ca02784fe04',phase:'P3',label:'CAD-46'},
  {id:'fba92720-7983-43a4-99b5-0e2d3931c461',phase:'P3',label:'CAD-47'},
  {id:'41889471-11d3-4ff3-9924-79ca4f7627a2',phase:'P3',label:'CAD-48'},
  {id:'32814435-f9b0-476c-b97e-70cd77c7d14f',phase:'P3',label:'CAD-49'},
  {id:'633a8c11-2a76-4219-a23e-84a7b84af1a5',phase:'P3',label:'CAD-50'},
  {id:'5b15868e-b954-4230-a8fe-a3d043abf75c',phase:'P3',label:'CAD-51'},
  {id:'0ab5a588-e83f-447e-a40e-ec2241850b9d',phase:'P3',label:'CAD-52'},
  {id:'49af2dd3-e232-4d89-917b-3e42dc353260',phase:'P4',label:'CAD-27'},
  {id:'159f5b7d-a293-4f9b-a7c3-526a9a676830',phase:'P4',label:'CAD-28'},
  {id:'0ac5a3b8-1b2e-4701-a031-1fa73d356496',phase:'P4',label:'CAD-29'},
  {id:'60e9b453-3a75-4097-a8c9-bee69121fdf6',phase:'P4',label:'CAD-30'},
  {id:'5cd1c9d2-0b5b-42a5-9fc8-15ba6a5de739',phase:'P4',label:'CAD-53'},
  {id:'d2ab5f8f-73eb-4d0e-849c-578da381d544',phase:'P4',label:'CAD-54'},
  {id:'246c518b-fd1f-4bca-b900-0f391756e509',phase:'P4',label:'CAD-55'},
  {id:'6e4e01bb-65f0-4842-bf7d-f603bc120334',phase:'P4',label:'CAD-56'},
  {id:'acc3104d-2362-4906-aa03-f816fe9612cb',phase:'P4',label:'CAD-57'},
  {id:'f8ccfe40-dcc6-42e4-bbce-2f647b5cff6f',phase:'P4',label:'CAD-58'},
  {id:'90bc18cb-ac55-49d1-9af9-813867537186',phase:'P4',label:'CAD-59'},
  {id:'a0663376-5931-42fc-b4f7-7d08731b87b6',phase:'P5',label:'CAD-31'},
  {id:'b76694f0-d3aa-46f4-8d6c-51e8265e2412',phase:'P5',label:'CAD-32'},
  {id:'6d11af10-8a83-4776-8663-f45489d9db68',phase:'P5',label:'CAD-33'},
  {id:'421c9f76-5f71-4322-9941-44262c2b29ab',phase:'P5',label:'CAD-34'},
  {id:'8b9f9f58-090c-4c8e-bfd7-d73e4878a934',phase:'P5',label:'CAD-35'},
  {id:'7d58a32d-ae96-42ec-a453-b7914f401597',phase:'P5',label:'CAD-36'},
  {id:'041ec0c4-f8b8-44a8-bf40-c0697d1e0422',phase:'P5',label:'CAD-37'},
  {id:'868438aa-9686-4dc2-83ec-63e5abee0152',phase:'P5',label:'CAD-60'},
  {id:'b1c8e34f-f490-4e8c-9f98-9d966428461e',phase:'P5',label:'CAD-61'},
  {id:'2bc3918e-1254-4944-a305-47bd0e90fd59',phase:'P5',label:'CAD-62'},
  {id:'97cc411b-3e32-4988-88ae-cfb8afb51aef',phase:'P5',label:'CAD-63'},
  {id:'adc25cd2-6c9f-4b6d-81ac-da3a71a24959',phase:'P5',label:'CAD-64'},
  {id:'3ce80f9e-0287-47ea-8c6c-6aa606b9508d',phase:'P5',label:'CAD-65'},
  {id:'9b2ee9f4-382b-44a0-984c-fe6dd65fc742',phase:'P5',label:'CAD-66'},
  {id:'db5ef855-2e3d-40a1-b7e5-7278ec39640b',phase:'P6',label:'CAD-67'},
  {id:'9e29daf1-0db2-4090-92af-0dfb8cab72af',phase:'P6',label:'CAD-68'},
  {id:'7f672c8a-2338-4197-b0de-6f29417498a3',phase:'P6',label:'CAD-69'},
  {id:'d6a57d3c-d7ca-44ba-8b0b-0b69173984e1',phase:'P6',label:'CAD-70'},
  {id:'5ea3c8f9-6b4a-4db7-89b5-6a01df4be097',phase:'P6',label:'CAD-71'},
  {id:'fc053d46-fc93-444d-8328-6a1301f8cb88',phase:'P6',label:'CAD-72'},
  {id:'ae0a32a6-74fa-41e7-bfcf-a1fb4aa4b3c5',phase:'P6',label:'CAD-73'},
  {id:'74b04cba-135d-4c01-a71d-92edd669f684',phase:'P7',label:'CAD-74'},
  {id:'2ebbaa3a-90e8-403b-99c2-cd1d869304de',phase:'P7',label:'CAD-75'},
  {id:'5ad33982-2241-471c-9081-cdfd3f10b1e8',phase:'P7',label:'CAD-76'},
  {id:'1528bc0a-f40d-4d85-b468-1dbb37203b0b',phase:'P7',label:'CAD-77'},
  {id:'cc7c3711-eb1e-4b94-b039-7d8ca4ab1972',phase:'P7',label:'CAD-78'},
  {id:'0adb2306-e514-439f-892a-688a7d2f92df',phase:'P7',label:'CAD-79'},
  {id:'de844c47-b836-48ba-a672-0dd9911e454d',phase:'P7',label:'CAD-80'},
  {id:'3d5d1627-9d26-4dab-be28-0503f6e886c9',phase:'P7',label:'CAD-81'},
  {id:'ae0707a8-bf19-475a-a4ec-8cef10bedeb0',phase:'P7',label:'CAD-82'},
  {id:'63ea1556-6dd2-42b2-bc48-1135d6fec152',phase:'P7',label:'CAD-83'},
  {id:'bef8f571-e50e-4ba4-b447-e9f8b5c2a718',phase:'P7',label:'CAD-84'},
  {id:'192f7352-381c-47a5-9bdd-8d64a3f2ab6f',phase:'P7',label:'CAD-85'},
];

function gql(query,variables={}){
  return new Promise((resolve,reject)=>{
    const body=JSON.stringify({query,variables});
    const req=https.request({
      hostname:'api.linear.app',path:'/graphql',method:'POST',
      headers:{'Authorization':API_KEY,'Content-Type':'application/json','Content-Length':Buffer.byteLength(body)},
    },res=>{
      let data='';
      res.on('data',d=>data+=d);
      res.on('end',()=>{try{resolve(JSON.parse(data));}catch(e){reject(new Error(data));}});
    });
    req.on('error',reject);
    req.write(body);
    req.end();
  });
}

function sleep(ms){return new Promise(r=>setTimeout(r,ms));}

async function updateDueDate(issueId,dueDate,label){
  const r=await gql('mutation U($id:String!,$input:IssueUpdateInput!){issueUpdate(id:$id,input:$input){success issue{identifier dueDate}}}',{id:issueId,input:{dueDate}});
  const ok=r?.data?.issueUpdate?.success;
  console.log('  '+(ok?'OK':'FAIL')+' '+label+' -> '+dueDate);
  if(!ok)console.error('   ',JSON.stringify(r?.errors||r));
  return ok;
}

async function main(){
  console.log('=== Updating due dates... ===');
  let ok=0,fail=0;
  for(const issue of ISSUE_MAP){
    const success=await updateDueDate(issue.id,DATES[issue.phase],issue.label);
    if(success)ok++;else fail++;
    await sleep(250);
  }
  console.log('Result: '+ok+' updated, '+fail+' failed');
}
main().catch(console.error);
