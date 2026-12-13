const $ = selector => document.querySelector(selector);
const all = selector => [...document.querySelectorAll(selector)];
const query = $('input'), statusFilter = $('select'), platform = $('#platform'), sort = $('#sort');
const dialog = $('dialog'), profile = $('#profile'), table = $('tbody');
const apps = data.map(([name,agency,platforms,downloads,rating,date,status,group,confidence,sources,reported]) => ({
  name,agency,platforms,downloads,rating,date,status,group,confidence,sources,reported,
  count: downloads === '—' ? null : Number(downloads.replace(/[, +]/g,'')),
  search: [name,agency,platforms].join(' ').toLowerCase()
}));
const total = apps.reduce((sum,a) => sum + a.count,0);
const leaders = apps.slice(0,5);
const grouped = ['live','removed','mixed'].flatMap(group => apps.filter(a=>a.group===group));
let current, list, selected, copyTimer;
function element(tag, text, cls='') {
  const node=document.createElement(tag);
  node.className=cls;
  node.textContent=text;
  return node;
}
function linkFor(app) {
  const url = new URL(location.pathname, location.href);
  url.searchParams.set('app',app.name);
  return url.href;
}
function show(app, collection) {
  list=collection;
  selected=app;
  const n=list.indexOf(app);
  clearTimeout(copyTimer);
  $('#copy').textContent='Copy link';
  $('#position').textContent='App '+(n+1)+' of '+list.length;
  $('#prev').disabled=n===0;
  $('#next').disabled=n===list.length-1;
  const h=element('h2',app.name);
  h.id='appTitle';
  const details=element('dl','');
  for(const [field,value] of [
    ['Downloads',app.downloads],['Rating / 5',app.rating],['Platforms',app.platforms],
    ['Last updated',app.date],['Status',app.status],['Agency attribution',app.confidence]
  ]) details.append(element('dt',field),element('dd',value));
  profile.replaceChildren(h,element('p',app.agency),details);
  if(app.reported) profile.append(element('p','Download record · '+app.reported,'source'));
  const links=element('div','','sources');
  app.sources.forEach(src=>{
    const url=new URL(src);
    const a=element('a',url.hostname.replace(/^www\./,'')+' ↗');
    a.href=url.href;
    a.target='_blank';
    a.rel='noopener noreferrer';
    links.append(a);
  });
  profile.append(links);
  if(!dialog.open) dialog.showModal();
  dialog.scrollTop=0;
}
$('#close').onclick=()=>dialog.close();
dialog.onclick=e=>{
  const r=dialog.getBoundingClientRect();
  if(e.target===dialog && (e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom))dialog.close();
};
dialog.onclose=()=>{
  if(new URLSearchParams(location.search).has('app')) history.replaceState(null,'',location.pathname);
};
$('#prev').onclick=()=>show(list[list.indexOf(selected)-1],list);
$('#next').onclick=()=>show(list[list.indexOf(selected)+1],list);
$('#copy').onclick=async()=>{
  const url=linkFor(selected);
  try{
    await navigator.clipboard.writeText(url);
    $('#copy').textContent='Copied!';
    clearTimeout(copyTimer);
    copyTimer=setTimeout(()=>$('#copy').textContent='Copy link',1800);
  }catch{window.prompt('Copy this link',url)}
};
$('#six').onclick=()=>show(apps.find(a=>a.count===6),apps);

const bars=leaders.map((app,i)=>{
  const button=element('button','','rank');
  const track=element('span','','track');
  const bar=element('i',''),value=element('strong','');
  track.append(bar);
  button.append(element('span',app.name.replace(' (SSF)','')),track,value);
  button.style.animationDelay=i*50+'ms';
  button.onclick=()=>show(app,leaders);
  $('#bars').append(button);
  return {app,bar,value};
});
function chart(mode){
  for(const b of all('[data-mode]')) b.setAttribute('aria-pressed',b.dataset.mode===mode);
  for(const {app,bar,value} of bars){
    const ratio=mode==='rating'?Number(app.rating)/5:app.count/(mode==='share'?total:leaders[0].count);
    bar.style.transform='scaleX('+ratio+')';
    value.textContent=mode==='rating'?Number(app.rating).toFixed(1)+' / 5':mode==='share'?(ratio*100).toFixed(1)+'%':app.downloads;
  }
  $('.explain').textContent={
    downloads:'Estimates for the five most downloaded apps.',
    share:'Share of all downloads recorded across 74 listings.',
    rating:'Ratings out of 5, in download order.'
  }[mode];
}
all('[data-mode]').forEach(b=>b.onclick=()=>chart(b.dataset.mode));
chart('downloads');

const matrix=$('.matrix'), peek=$('.peek');
const tiles=grouped.map((app,i)=>{
  const tile=element('button','','tile '+app.group);
  tile.setAttribute('aria-label',app.name+' · '+app.status);
  tile.tabIndex=i===0?0:-1;
  tile.style.animationDelay=Math.floor(i/21)*50+'ms';
  const hint=()=>peek.textContent=app.name+' · '+app.status;
  tile.onpointerenter=hint;
  tile.onfocus=()=>{tiles.forEach(t=>t.tabIndex=-1);tile.tabIndex=0;hint()};
  tile.onclick=()=>show(app,grouped);
  tile.onkeydown=e=>{
    const cols=getComputedStyle(matrix).gridTemplateColumns.split(' ').length;
    const step={ArrowLeft:-1,ArrowRight:1,ArrowUp:-cols,ArrowDown:cols}[e.key];
    if(step){e.preventDefault();tiles[i+step]?.focus()}
  };
  matrix.append(tile);
  return tile;
});
matrix.onpointerleave=()=>{if(!matrix.contains(document.activeElement))peek.textContent='Explore the 103 listings'};
function reset(){
  query.value=statusFilter.value=platform.value='';
  sort.value='most';
}
all('[data-status]').forEach(b=>{
  b.onclick=()=>{
    reset();
    statusFilter.value=b.dataset.status;
    render();
    $('#directory').focus({preventScroll:true});
    $('#directory').scrollIntoView();
  };
  b.onpointerenter=()=>matrix.dataset.highlight=b.dataset.status;
  b.onpointerleave=()=>delete matrix.dataset.highlight;
});
function render(){
  const terms=query.value.toLowerCase().trim().split(/\s+/);
  current=apps.filter(a=>terms.every(t=>a.search.includes(t)) &&
    (!statusFilter.value||a.group===statusFilter.value) &&
    (!platform.value||a.platforms.split(/[^a-zA-Z]+/).includes(platform.value)));
  const compare={
    least:(a,b)=>(a.count??Infinity)-(b.count??Infinity),
    rating:(a,b)=>(Number(b.rating)||0)-(Number(a.rating)||0),
    name:(a,b)=>a.name.localeCompare(b.name),
    recent:(a,b)=>(b.date==='—'?'':b.date).localeCompare(a.date==='—'?'':a.date)
  };
  if(compare[sort.value])current.sort(compare[sort.value]);
  table.replaceChildren();
  $('output').textContent=current.length+' of 103 apps';
  const ranges=[[100000,'100,000 and above'],[10000,'10,000 to 99,999'],[1000,'1,000 to 9,999'],[0,'Under 1,000'],[-1,'Downloads unavailable']];
  const groups=new Map();
  for(const a of current){
    const key=['most','least'].includes(sort.value)?ranges.find(([min])=>(a.count??-1)>=min)[1]:'';
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push(a);
  }
  for(const [label,batch] of groups){
    if(label){
      const group=table.insertRow();group.className='group';
      const cell=group.insertCell();cell.colSpan=6;
      const title=element('span',label);
      title.append(element('b',batch.length+(batch.length===1?' app':' apps')));
      cell.append(title);
    }
    for(const a of batch){
      const row=table.insertRow();row.className='app';
      const first=row.insertCell();
      const name=element('button',a.name,'name');
      name.setAttribute('aria-haspopup','dialog');
      first.append(name,element('small',a.agency));
      row.onclick=e=>{
        if(e.target!==name&&window.getSelection().toString())return;
        show(a,current);
      };
      for(const [title,value] of [['Downloads',a.downloads],['Rating / 5',a.rating],['Platforms',a.platforms],['Updated',a.date],['Status',a.status]]){
        const cell=row.insertCell();cell.dataset.title=title;
        cell.append(element('span',value,title==='Status'?'status '+a.group:''));
      }
    }
  }
  if(!current.length){
    const cell=table.insertRow().insertCell();
    cell.colSpan=6;cell.className='empty';cell.textContent='No matches. Try another search or reset the filters.';
  }
}
query.oninput=statusFilter.onchange=sort.onchange=platform.onchange=render;
$('#clear').onclick=()=>{reset();render();query.focus()};
const jump=$('.up');
new IntersectionObserver(([entry])=>jump.hidden=entry.boundingClientRect.top>0||entry.isIntersecting).observe($('nav'));
document.addEventListener('keydown',e=>{
  if(e.key==='/'&&!dialog.open&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!e.target.matches('input,select,textarea')){
    e.preventDefault();query.focus();query.select();
  }
});
render();
const target=apps.find(a=>a.name===new URLSearchParams(location.search).get('app'));
if(target)show(target,apps);
