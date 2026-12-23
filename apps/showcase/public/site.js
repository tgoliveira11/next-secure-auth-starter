const byId = id => document.getElementById(id);
const menu = byId('menu');
function toggleMenu(open) {
  menu.setAttribute('aria-expanded', String(open));
  byId('nav').classList.toggle('open', open);
}
menu.onclick = () => toggleMenu(!byId('nav').classList.contains('open'));
byId('nav').onclick = () => toggleMenu(false);
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && byId('nav').classList.contains('open')) {
    toggleMenu(false);
    menu.focus();
  }
});

const email = 'alex@example.invalid';
const methods = {
  password: [
    ['Identify account', 'Email address', 'A saved login fills the email. You can still choose a passkey on this screen.', email, 'Continue'],
    ['Check password', 'Enter password', 'The site checks the submitted password before issuing a session or an MFA challenge.', '••••••••••••', 'Verify sample password']
  ],
  passkey: [
    ['Choose a passkey', 'Email address', 'In the staged flow, focusing the passkey button pauses automatic password sign-in.', email, 'Use passkey'],
    ['Verify with WebAuthn', 'Confirm the request', 'Your authenticator asks for approval and signs a challenge for this site. The server checks the response.', 'Simulated authenticator', 'Simulate approval']
  ],
  oauth: [
    ['Choose a provider', 'Social sign-in', 'Pick a sample identity provider. This demo stays on the page.', '', 'Simulate provider sign-in'],
    ['Handle callback', 'Identity returned', 'The app checks the provider identity and account policy before granting access.', email, 'Check account policy']
  ],
  magic: [
    ['Request a link', 'Sign in by email', 'When magic links are enabled, the app sends a limited-use link. This simulation sends no email.', email, 'Simulate delivery'],
    ['Verify the link', 'Open your inbox', 'The app validates the link and checks whether another factor is required.', 'Sample sign-in link', 'Open sample link']
  ]
};
const second = ['Verify second factor', 'Authenticator code', 'The session is still pending. Enpass can fill a saved six-digit TOTP. The server must verify it.', '042 861', 'Verify sample code'];
const final = ['Start session','Signed in','All required checks passed. In a connected app you would now enter the dashboard.',email,'Run again'];
let method = 'password';
let index = 0;
let provider = 'Google';
function showStep() {
  const stages = [...methods[method], ...(byId('mfa').checked ? [second] : []), final];
  const current = stages[index];
  const [,title,description,value,button] = current;
  const frame = byId('frame');
  const heading = document.createElement('h3');
  heading.textContent = method === 'oauth' && index === 1 ? provider + ' callback' : title;
  const text = document.createElement('p');
  text.textContent = description;
  frame.replaceChildren(heading, text);
  if (value) {
    const field = document.createElement('code');
    field.textContent = value;
    frame.append(field);
  } else {
    const pick = document.createElement('select');
    pick.setAttribute('aria-label', 'OAuth provider');
    for (const name of ['Google', 'GitHub', 'Apple', 'Microsoft Entra ID']) pick.add(new Option(name, name));
    pick.value = provider;
    pick.onchange = () => { provider = pick.value; };
    frame.append(pick);
  }
  byId('go').textContent = button;
  byId('go').onclick = () => { index = (index + 1) % stages.length; showStep(); };
  byId('timeline').replaceChildren(...stages.map(([label],i) => {
    const item = document.createElement('li');
    const number = document.createElement('span');
    number.className = 'stepno';
    number.textContent = i < index ? '✓' : String(i+1).padStart(2,'0');
    if (i === index) item.setAttribute('aria-current','step');
    if (i < index) item.className = 'done';
    item.append(number,label);
    return item;
  }));
}
function restart() { index = 0; showStep(); }
const methodsButtons = document.querySelectorAll('[data-flow]');
for (const button of methodsButtons) {
  button.onclick = () => {
    method = button.dataset.flow;
    for (const other of methodsButtons) other.setAttribute('aria-pressed', String(other === button));
    restart();
  };
}
byId('reset').onclick = restart;
byId('mfa').onchange = restart;
restart();

function restoreSessions() {
  byId('event').textContent = 'Simulation · 3 active sessions';
  byId('sessions').replaceChildren(...['Firefox · Linux','Safari · iOS','Chrome · macOS'].map((name, i) => {
    const row = document.createElement('div');
    row.className = 'session';
    const identity = document.createElement('div');
    const status = document.createElement('small');
    status.textContent = ['Current device','Last seen 8 minutes ago','Last seen yesterday'][i];
    identity.append(name,status);
    row.append(identity);
    if (i) {
      const revoke = document.createElement('button');
      revoke.textContent = 'Revoke';
      revoke.setAttribute('aria-label','Revoke '+name);
      revoke.onclick = () => {
        status.textContent = 'Revoked';
        revoke.remove();
        const remaining = byId('sessions').querySelectorAll('button').length + 1;
        byId('event').textContent = 'Simulation · ' + name + ' revoked · ' + remaining + ' active';
        (byId('sessions').querySelector('button') || byId('restore')).focus({preventScroll:true});
      };
      row.append(revoke);
    }
    return row;
  }));
}
byId('restore').onclick = restoreSessions;
restoreSessions();
byId('scope').onchange = () => {
  const status = byId('scope').value;
  byId('result').textContent = {
    200:'200 OK · Access granted',
    401:'401 Unauthorized · A valid key is required',
    403:'403 Forbidden · Missing reports:read'
  }[status];
  byId('result').classList.toggle('ok', status === '200');
};
byId('scope').onchange();
byId('copy').onclick = async () => {
  const command = document.querySelector('.command code');
  try {
    await navigator.clipboard.writeText(command.textContent);
    byId('copy').textContent = 'Copied!';
  } catch {
    window.getSelection().selectAllChildren(command);
    byId('copy').textContent = 'Selected';
  }
  setTimeout(() => { byId('copy').textContent = 'Copy'; }, 2200);
};
