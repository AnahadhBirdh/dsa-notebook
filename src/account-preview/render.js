class DCLogic {
  setState(next) { this.state = {...this.state,...next}; render(); }
}
const component = new Component();
const host = document.querySelector('x-dc');
const template = host.cloneNode(true);
function resolve(value, env) {
  return value.split('.').reduce((obj, key) => obj?.[key], env);
}
const expression = /{{\s*([\w.]+)\s*}}/g;
function interpolate(value, env) {
  return value.replace(expression, (_, key) => resolve(key, env) ?? '');
}
function walk(source, parent, env) {
  if (source.nodeType === 3) {
    parent.append(document.createTextNode(interpolate(source.data, env)));
    return;
  }
  if (source.nodeType !== 1) return;
  if (source.localName === 'sc-for') {
    const key = source.getAttribute('list').slice(2,-2).trim();
    for (const item of resolve(key,env) ?? []) {
      const scope = {...env,[source.getAttribute('as')]:item};
      for (const child of source.childNodes) walk(child,parent,scope);
    }
    return;
  }
  if (source.localName === 'sc-if' || source.localName === 'helmet') {
    if (source.localName==='helmet' || resolve(source.getAttribute('value').slice(2,-2).trim(),env))
      for (const child of source.childNodes) walk(child,source.localName==='helmet'?document.head:parent,env);
    return;
  }
  const target = source.cloneNode(false);
  for (const attr of source.attributes) {
    const value = interpolate(attr.value,env);
    if (attr.name.toLowerCase().startsWith('on')) {
      target.removeAttribute(attr.name);
      const action = resolve(attr.value.slice(2,-2).trim(),env);
      if (typeof action === 'function') target.addEventListener(attr.name.slice(2).toLowerCase(),action);
    } else if (attr.value!==value) target.setAttribute(attr.name,value);
  }
  for (const child of source.childNodes) walk(child,target,env);
  if (target.localName === 'button' && /save\(\)|continue with google|use another account|^merge$|^not now$/i.test(target.textContent.trim())) {
    target.disabled = true;
    target.title = 'Account setup is disabled in this preview';
  }
  parent.append(target);
}
function render(){
  const field=document.activeElement;
  const input=field?.localName==='input' && field.type==='search';
  const fragment=document.createDocumentFragment();
  for(const node of template.childNodes) if(node.localName!=='helmet') walk(node,fragment,component.renderVals());
  host.replaceChildren(fragment);
  if(input) host.querySelector('input[type=search]')?.focus({preventScroll:true});
  reportHeight();
}
const helmet=template.querySelector('helmet');
if(helmet) walk(helmet,document.head,{});
render();
const routes = {
  'Main.dc.html': '/account-preview/profile',
  'Leaderboard.dc.html': '/account-preview/leaderboard',
  'Classmate.dc.html': '/u/meera',
  'States.dc.html': '/account-preview',
};
document.addEventListener('click', (event) => {
  const href = event.target.closest('a')?.getAttribute('href');
  if (!href) return;
  if (Object.hasOwn(routes, href)) {
    event.preventDefault();
    parent.postMessage({ type: 'account-preview:navigate', route: routes[href] }, '*');
  } else if (href === '#') {
    event.preventDefault();
  }
});
function reportHeight() {
  parent.postMessage({ type: 'account-preview:height', height: Math.ceil(host.getBoundingClientRect().height) }, '*');
}
new ResizeObserver(reportHeight).observe(host);
