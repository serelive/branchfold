"""Real Firefox regression suite; start Vite on :5174 and geckodriver on :4444.
Uses Python's standard library, an isolated profile, and disposable localStorage.
Run: python3 tests/browser_markdown.py
"""
import argparse, atexit, base64, datetime, json, pathlib, tempfile, time, urllib.request

parser=argparse.ArgumentParser()
parser.add_argument('--app-url',default='http://127.0.0.1:5174/')
parser.add_argument('--webdriver',default='http://127.0.0.1:4444')
args=parser.parse_args()
APP_URL=args.app_url
ARTIFACTS=pathlib.Path(__file__).resolve().parents[1]/'.tools/browser-regression'
ARTIFACTS.mkdir(parents=True,exist_ok=True)
profile=tempfile.mkdtemp(prefix='profile-',dir=ARTIFACTS)
capabilities={'capabilities':{'alwaysMatch':{'browserName':'firefox','moz:firefoxOptions':{'args':['-headless','-profile',profile]}}}}
request=urllib.request.Request(args.webdriver+'/session',data=json.dumps(capabilities).encode(),headers={'Content-Type':'application/json'})
with urllib.request.urlopen(request,timeout=60) as response:
 session=json.load(response)['value']['sessionId']
BASE=args.webdriver+'/session/'+session
def req(path,data=None,method=None):
 r=urllib.request.Request(BASE+path,data=json.dumps(data).encode() if data is not None else None,headers={'Content-Type':'application/json'},method=method)
 try:
  with urllib.request.urlopen(r,timeout=45) as response:return json.load(response)['value']
 except urllib.error.HTTPError as e: raise RuntimeError(e.read().decode())
def js(code,*args):return req('/execute/sync',{'script':code,'args':list(args)})
def wait(code):
 for _ in range(100):
  if js('return '+code): return
  time.sleep(.05)
 raise AssertionError(code)
def el(selector):return req('/element',{'using':'css selector','value':selector})['element-6066-11e4-a52e-4f735466cecf']
def click(selector):req('/element/'+el(selector)+'/click',{})
def text(selector,value):req('/element/'+el(selector)+'/value',{'text':value})
def keys(*values):
 a=[]
 for value in values:
  if isinstance(value,tuple):
   for v in value:a.append({'type':'keyDown','value':v})
   for v in reversed(value):a.append({'type':'keyUp','value':v})
  else:a += [{'type':'keyDown','value':value},{'type':'keyUp','value':value}]
 req('/actions',{'actions':[{'type':'key','id':'keys','actions':a}]})
def button(label):
 settings_labels={'Descendant intervals','Directory guides','Ancestor titles','Unchecked branch bars','Expanded branch bars','Leaf drawings','Export JSON','Import JSON','Export Markdown','Import Markdown'}
 in_settings=label in settings_labels
 if in_settings and js('return document.querySelector(".settings-trigger")?.getAttribute("aria-expanded")==="false"'):
  click('.settings-trigger')
 ident=js('return [...document.querySelectorAll("button")].find(b=>(b.textContent===arguments[0] || b.getAttribute("aria-label")===arguments[0]) && !b.closest("[inert]") && b.getClientRects().length && (!b.closest("details") || b.closest("details").open))',label)
 assert ident,label
 js('arguments[0].scrollIntoView({block:"nearest",inline:"nearest"})',ident)
 for _ in range(40):
  if js('const b=arguments[0],r=b.getBoundingClientRect();return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.closest("button")===b',ident):break
  time.sleep(.05)
 else:raise AssertionError('Button remained covered: '+label)
 req('/element/'+ident['element-6066-11e4-a52e-4f735466cecf']+'/click',{})
 if in_settings: click('.settings-heading button')
def load(nodes,url=None):
 if url is None: url=APP_URL
 req('/url',{'url':url}); wait('document.querySelector("main") !== null')
 js('localStorage.setItem("branchfold.tree.v1",JSON.stringify({version:1,nodes:arguments[0]}))',nodes)
 req("/refresh",{})
 wait('document.querySelector("main") !== null')
def stored():return js('return JSON.parse(localStorage.getItem("branchfold.tree.v1")).nodes')

def close_session():
 try: req('',method='DELETE')
 except Exception: pass
atexit.register(close_session)
# Markdown and JSON feed one independent editor tree.
source = "# Project\n\nIntro context\n\n- [ ] Parent\n  - [x] Child\n\n  Notes stay here.\n\n- [ ] Other\n\n```md\n- [ ] Code example\n```\n"
fixture_path = ARTIFACTS / 'markdown-plan.md'
fixture_path.write_text(source)
load([{'id':'existing','title':'Existing','done':False,'children':[]}])
if not js("return !!window.showDirectoryPicker"):
 assert js('return document.querySelector(".settings-panel").textContent.includes("Folder access unavailable. Use Export JSON.")')
assert js('return document.querySelector(".workspace").classList.contains("directory-guides")')
assert js('return document.querySelector(".workspace").classList.contains("leaf-drawings")')
text('input[aria-label="Markdown import"]', str(fixture_path))
wait('document.querySelector(".import-preview") !== null')
button('Replace tree')
assert [n['title'] for n in stored()] == ['Parent', 'Other']
assert stored()[0]['children'][0]['title'] == 'Child'
assert 'Intro context' not in js('return document.body.textContent')
assert js('return [...document.querySelectorAll("button")].some(b=>b.textContent === "Open Markdown view")') is False
click('input[data-node-id]');keys(*' edited');keys('\ue00c')
assert stored()[0]['title'] == 'Parent edited'
button('Node control Parent edited')
assert js('return document.querySelectorAll("input[data-node-id]").length') == 2
button('Node control Parent edited')
keys('f')
assert js('return document.querySelectorAll("input[data-node-id]").length') == 2
button('All tasks')
# Append roots with distinct IDs; repeated imports must not collide.
js('const s=document.querySelector(arguments[0]);s.value="append";s.dispatchEvent(new Event("change",{bubbles:true}))', 'select[aria-label="Import mode"]')
text('input[aria-label="Markdown import"]', str(fixture_path));wait('document.querySelector(".import-preview") !== null');button('Append tasks')
assert len(stored()) == 4
assert len({n['id'] for n in stored()}) == 4
button('Undo');assert len(stored()) == 2
# Capture export content without sending it anywhere or writing to Downloads.
js('window.originalCreateURL=URL.createObjectURL;URL.createObjectURL=blob=>{window.exportedBlob=blob;return window.originalCreateURL(blob)};HTMLAnchorElement.prototype.click=function(){}')
button('Export Markdown')
exported=req('/execute/async',{'script':'const done=arguments[arguments.length-1];window.exportedBlob.text().then(done);','args':[]})
assert exported == '- [ ] Parent edited\n  - [x] Child\n- [ ] Other\n'
assert fixture_path.read_text() == source
(ARTIFACTS/'markdown-editor.png').write_bytes(base64.b64decode(req('/screenshot')))
req('/refresh',{});wait('document.querySelector("main") !== null')
assert stored()[0]['title'] == 'Parent edited'
print('PASS: unified Markdown import/edit/export, default visuals, append/replace, undo, focus, reload, original-file preservation')

# Switch between independent workspaces, including a native cross-workspace paste.
def double_tab(selector):
 req('/actions',{'actions':[{'type':'pointer','id':'mouse','parameters':{'pointerType':'mouse'},'actions':[
  {'type':'pointerMove','duration':0,'origin':js('return document.querySelector(arguments[0])',selector),'x':0,'y':0},
  *([{'type':'pointerDown','button':0},{'type':'pointerUp','button':0}]*2)]}]})
double_tab('.space-trigger')
keys(('\ue009', 'a'), ('\ue009', 'x'))
assert js('return document.activeElement.value === "" && !document.querySelector(".pre-cut")')
keys(*'Research', '\ue007')
wait('document.querySelector(".space-trigger strong").textContent === "Research"')
js('document.querySelector("[data-row-id]").focus()')
keys(('\ue009', 'x'))
wait('document.querySelector(".pre-cut")')
button('+ New workspace')
keys(*'Courses', '\ue007')
wait('document.querySelector(".space-trigger strong").textContent === "Courses"')
def tab_positions():
 return js('return [...document.querySelectorAll(".space-tab")].map(b => [b.textContent, b.offsetLeft, b.offsetWidth])')
positions = tab_positions()
assert [name for name, _, _ in positions] == ['Research', 'Courses']
assert js('return !document.querySelector("[data-row-id]")')
js('document.querySelector(".primary").focus()')
keys(('\ue009', 'v'))
wait('document.querySelectorAll("[data-row-id]").length === 2')
button('Undo')
button('+ Add root task')
keys(*'Lecture', '\ue00c')
click('.space-tab:not([aria-current])')
assert js('return document.querySelectorAll("[data-row-id]").length === 3 && !document.querySelector(".pre-cut")')
assert stored()[0]['title'] == 'Parent edited'
assert tab_positions() == positions
click('.space-tab:not([aria-current])')
req('/refresh', {})
wait('document.querySelector(".title")?.value === "Lecture"')
assert tab_positions() == positions
assert js('return document.querySelectorAll("[data-row-id]").length === 1')
req('/window/rect', {'width': 420, 'height': 760})
assert js('document.querySelector(".space-trigger").click();return !document.querySelector(".space-panel")')
(ARTIFACTS/'workspaces.png').write_bytes(base64.b64decode(req('/screenshot')))
print('PASS: workspace rename, creation, native cut/paste isolation, undo, switching, reload and narrow layout')

# Drag a whole subtree to the other workspace, then undo from the destination.
button('Switch to Research')
wait('document.querySelectorAll("[data-row-id]").length === 3')
source_handle = js('return document.querySelector(".node-control")')
destination = js('return document.querySelector(".space-tabs [data-space-id]")')
req('/actions', {'actions': [{'type': 'pointer', 'id': 'mouse', 'parameters': {'pointerType': 'mouse'}, 'actions': [
    {'type': 'pointerMove', 'duration': 0, 'origin': source_handle, 'x': 0, 'y': 0},
    {'type': 'pointerDown', 'button': 0},
    {'type': 'pointerMove', 'duration': 220, 'origin': destination, 'x': 0, 'y': 0},
    {'type': 'pause', 'duration': 100},
    {'type': 'pointerUp', 'button': 0}]}]})
wait('document.querySelector(".move-feedback")')
assert [n['title'] for n in stored()] == ['Other']
(ARTIFACTS/'workspace-moved.png').write_bytes(base64.b64decode(req('/screenshot')))
button('Open')
wait('document.querySelectorAll(".title").length === 2')
wait('document.activeElement.getAttribute("aria-label") === "Parent edited"')
assert js('return document.activeElement.getAttribute("aria-expanded")')=='false'
keys('\ue014')
assert js('return [...document.querySelectorAll(".title")].map(n=>n.value)') == ['Lecture', 'Parent edited', 'Child']
button('Undo')
assert js('return document.querySelectorAll(".title").length === 1')
button('Switch to Research')
js('document.querySelector("[data-row-id]").focus()')
keys('m', ('\ue008', '\ue007'))
wait('document.querySelector(".move-feedback")')
button('Undo move')
assert [n['title'] for n in stored()] == ['Parent edited', 'Other']
print('PASS: Firefox workspace drop, destination undo, keyboard move and source undo')

# The + target also accepts tasks. Start low in a long tree so the
# sticky workspace strip must remain reachable with the pointer held down.
many = [{'id': str(i), 'title': 'Task ' + str(i), 'done': False, 'children': []} for i in range(40)]
load(many)
js('document.querySelectorAll(".node-control")[38].scrollIntoView({block:"center"})')
def pointer_actions(actions):
 req('/actions', {'actions': [{'type': 'pointer', 'id': 'mouse', 'parameters': {'pointerType': 'mouse'}, 'actions': actions}]})
pointer_actions([
    {'type': 'pointerMove', 'duration': 0, 'origin': js('return document.querySelectorAll(".node-control")[38]'), 'x': 0, 'y': 0},
    {'type': 'pointerDown', 'button': 0},
    {'type': 'pointerMove', 'duration': 80, 'origin': 'pointer', 'x': 36, 'y': -36}])
wait('document.querySelector(".space-new")')
pointer_actions([{'type': 'pointerMove', 'duration': 160, 'origin': js('return document.querySelector(".space-new")'), 'x': 0, 'y': 0}])
wait('document.querySelector(".space-new.drop-space")')
(ARTIFACTS/'workspace-new.png').write_bytes(base64.b64decode(req('/screenshot')))
pointer_actions([{'type': 'pointerUp', 'button': 0}])
wait('document.querySelector(".move-feedback")')
assert len(stored()) == 39
button('Open')
wait('document.activeElement.getAttribute("aria-label") === "Task 38"')
assert js('return document.querySelector(".space-trigger strong").textContent') == 'Task 38'
req('/refresh', {})
wait('document.querySelector(".title")?.value === "Task 38"')
assert len(stored()) == 39
print('PASS: drag to create a workspace from a scrolled tree and reopen the result')

# Tab order survives creating by drag and switching between the first, middle and last tab.
positions = tab_positions()
assert [name for name, _, _ in positions] == ['Research', 'Courses', 'Task 38']
for name in ['Courses', 'Research', 'Task 38']:
 button('Switch to ' + name)
 assert tab_positions() == positions
 assert js('return document.querySelector(".space-tab[aria-current] strong").textContent') == name
def tab_drag(source, dest):
 pointer_actions([{'type':'pointerMove','duration':0,'origin':js('return document.querySelector(arguments[0])',source),'x':0,'y':0},
  {'type':'pointerDown','button':0},{'type':'pointerMove','duration':70,'origin':'pointer','x':0,'y':30}])
 wait('document.querySelector(".space-delete")')
 pointer_actions([{'type':'pointerMove','duration':180,'origin':js('return document.querySelector(arguments[0])',dest),'x':-8,'y':0},
  {'type':'pointerUp','button':0}])
tab_drag('.space-trigger','.space-tab:first-child')
assert [t[0] for t in tab_positions()]==['Task 38','Research','Courses']
req('/refresh',{})
wait('document.querySelector(".space-trigger")')
assert [t[0] for t in tab_positions()]==['Task 38','Research','Courses']
tab_drag('.space-trigger','.space-tab:last-child')
tab_drag('.space-tab:last-child','.space-tab:nth-child(2)')
assert [t[0] for t in tab_positions()]==['Research','Courses','Task 38']
double_tab('.space-tab[data-name="Courses"]')
wait('document.querySelector(".space-edit input")')
keys(*'Study','\ue00c')
assert js('return document.querySelector(".space-trigger").textContent')=='Courses'
button('Switch to Task 38')
tab_drag('.space-tab:first-child','.space-delete')
button('Cancel')
assert len(tab_positions())==3
# A scrolled strip should stay put when switching to another fully visible tab.
js('const css=document.createElement("style"); css.textContent="main { width: 320px }"; document.head.append(css); document.querySelector(".space-tabs").scrollLeft=500')
scroll = js('return document.querySelector(".space-tabs").scrollLeft')
assert scroll > 0
click('.space-tab[data-name="Courses"]')
assert js('return document.querySelector(".space-tabs").scrollLeft') == scroll
tab_drag('.space-tab[data-name="Task 38"]','.space-delete')
button('Delete permanently')
assert len(tab_positions())==2 and js('return document.querySelector(".title").value')=='Lecture'
print('PASS: workspace reorder, inline rename, drag deletion, confirmation and persistence')

# A day is a fixed queue parent. Its children can cross workspace boundaries.
js('localStorage.clear()')
req('/window/rect', {'width': 1180, 'height': 890})
def task(name, *children):
 return dict(id=name, title=name, done=False, children=list(children))
load([task('Workshop', task('Slides'), task('Rehearsal')), task('Review'), task('Book room')])
js('localStorage.setItem("branchfold.workspaces.v1",JSON.stringify({active:"main",spaces:[{id:"main",name:"Projects"},{id:"other",name:"Home"}]}))')
js('localStorage.setItem("branchfold.tree.v1:other",JSON.stringify({version:1,nodes:[{id:"Review",title:"Shopping",done:false,children:[],metadata:{queueDate:arguments[0],queueOrder:1}}]}))',js('return new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,10)'))
req('/refresh', {})
wait('document.querySelector(".queue-trigger")')
click('.queue-trigger')
wait('document.querySelector(".queue-item")')
def drag_queue(source, target, dy=0):
 def move(selector, duration, y):
  return {'type':'pointerMove', 'duration':duration, 'origin':js('return document.querySelector(arguments[0])', selector), 'x':0, 'y':y}
 pointer_actions([move(source, 0, 0), {'type':'pointerDown','button':0}, move(target, 200, dy), {'type':'pointerUp','button':0}])
def queued(day):
 return js('return [...document.querySelectorAll(arguments[0]+" .queue-link span:last-of-type")].map(x=>x.textContent)',day)
first, second = ['.queue-day:nth-child(%d)' % n for n in [1,2]]
drag_queue('[data-row-id="Workshop"] .node-control', first+' time')
assert queued(first)==['Shopping','Workshop'],queued(first)
drag_queue('[data-row-id="Review"] .node-control', first+' time')
assert queued(first)==['Shopping','Workshop','Review'],queued(first)
drag_queue('[aria-label="Move Shopping in queue"]','[aria-label="Show Review in task tree"]',7)
assert queued(first)==['Workshop','Review','Shopping'],queued(first)
drag_queue('[aria-label="Move Review in queue"]','[aria-label="Show Workshop in task tree"]',-8)
assert queued(first)==['Review','Workshop','Shopping'],queued(first)
drag_queue('[aria-label="Move Workshop in queue"]', second+' time')
assert queued(second)==['Workshop'] and queued(first)==['Review','Shopping']
assert [node['id'] for node in stored()]==['Workshop','Review','Book room']
assert [node['id'] for node in stored()[0]['children']]==['Slides','Rehearsal']
req('/refresh',{})
wait('document.querySelector(".queue-trigger")')
click('.queue-trigger')
assert queued(second)==['Workshop'] and queued(first)==['Review','Shopping']
click('[aria-label="Move Workshop in queue"]')
assert queued(second)==['Workshop','Slides','Rehearsal']
(ARTIFACTS/'queue.png').write_bytes(base64.b64decode(req('/screenshot')))
# A queue leaf changes its source, even across workspaces with matching IDs.
click('[aria-label="Move Shopping in queue"]')
assert js('return JSON.parse(localStorage.getItem("branchfold.tree.v1:other")).nodes[0].done')
assert not stored()[1]['done']
click('[aria-label="Move Shopping in queue"]')
assert not js('return JSON.parse(localStorage.getItem("branchfold.tree.v1:other")).nodes[0].done')
branch_handle = js('return document.querySelector(".queue-handle[aria-expanded]")')
def hold_branch():
 pointer_actions([{'type':'pointerMove','origin':branch_handle,'x':0,'y':0,'duration':0},
                  {'type':'pointerDown','button':0}, {'type':'pause','duration':600}])
 wait('document.querySelectorAll(".queue-done").length === 3')
hold_branch()
assert not stored()[0]['done']
pointer_actions([{'type':'pointerMove','duration':100,'origin':'pointer','x':8,'y':0}, {'type':'pointerUp','button':0}])
assert not stored()[0]['done'] and not js('return document.querySelector(".queue-done")')
hold_branch()
pointer_actions([{'type':'pointerUp','button':0}])
assert stored()[0]['done'] and all(child['done'] for child in stored()[0]['children'])
keys('\ue00d')
assert not stored()[0]['done'] and all(child['done'] for child in stored()[0]['children'])
click('[aria-label="Subtask control Slides"]')
assert not stored()[0]['children'][0]['done']
print('PASS: queue click, long press, drag cancellation, Space and nested completion')
click('[aria-label="Show Shopping in task tree"]')
wait('document.activeElement.getAttribute("aria-label")==="Shopping"')
assert queued(first)==['Review','Shopping']
print('PASS: drag outline to queue, reorder across workspaces, change day, reload and reveal source')

# Shared goals connect to project roots, including those in inactive workspaces.
click('.goals-trigger')
assert js('return document.querySelectorAll(".goal-project").length') == 4
click('.new-goal')
keys(*'Research', '\ue007')
click('.new-goal')
keys(*'Teaching', '\ue007')
click('.add-level')
keys(*'Prepare a talk', '\ue007')
parent = '[data-layer="1"] .goal-row'
child = '[data-layer="2"] .goal-row'
def point_to(selector):
 return {'type':'pointerMove','origin':js('return document.querySelector(arguments[0])',selector),'duration':120,'x':0,'y':0}
pointer_actions([point_to(parent+' .handle-right'), {'type':'pointerDown','button':0}, point_to(child+' .handle-left')])
wait('document.querySelector(".goal-row.available.drop-inside") && document.querySelector(".goal-row.unavailable")')
(ARTIFACTS/'goal-drag.png').write_bytes(base64.b64decode(req('/screenshot')))
pointer_actions([{'type':'pointerUp','button':0}])
drag_queue(child+' .handle-left', '.goal-project .goal-box')
wait('document.querySelectorAll(".goal-connections path[d]").length === 3')
(ARTIFACTS/'goals.png').write_bytes(base64.b64decode(req('/screenshot')))
assert not js('return document.querySelector(".goal-project .handle-right")')
def layer_titles(n):
 return js('return Array.from(document.querySelectorAll(arguments[0]),b=>[...b.childNodes].find(x=>x.nodeType===3).textContent)',f'[data-layer="{n}"] .goal-box')
drag_queue('[aria-label="Move or connect Teaching"]', parent+' .goal-box', -21)
assert layer_titles(1)==['Teaching','Research'],layer_titles(1)
drag_queue('[aria-label="Move or connect Teaching"]', child+' .goal-box', -21)
assert layer_titles(2)==['Teaching','Prepare a talk'],layer_titles(2)
wait('document.querySelectorAll(".goal-connections path").length === 2')
click('.goal-head [aria-label="Undo"]')
assert layer_titles(1)==['Teaching','Research']
wait('document.querySelectorAll(".goal-connections path").length === 3')
drag_queue('.goal-project .handle-left', child+' .goal-box', 21)
assert layer_titles(2)==['Prepare a talk','Workshop']
wait('document.querySelectorAll(".goal-connections path").length === 2')
click('.goal-head [aria-label="Undo"]')
drag_queue('[aria-label="Move or connect Shopping"]', child+' .goal-box', -21)
assert layer_titles(2)==['Shopping','Prepare a talk']
drag_queue('[aria-label="Connect Research"]', child+' .goal-box', -21)
wait('document.querySelectorAll(".goal-connections path").length === 2')
drag_queue('[aria-label="Connect Research"]', child+' .goal-box')
wait('document.querySelectorAll(".goal-connections path").length === 3')
(ARTIFACTS/'goal-handles.png').write_bytes(base64.b64decode(req('/screenshot')))
req('/refresh', {})
wait('document.querySelector(".goals-trigger")')
click('.goals-trigger')
wait('document.querySelectorAll(".goal-connections path[d]").length === 3')
assert layer_titles(2)==['Shopping','Prepare a talk']
for card in ['[aria-label="Move or connect Workshop"] + .goal-box', '[aria-label="Move or connect Prepare a talk"] + .goal-box']:
 click(card)
 wait('''(()=>{const color=getComputedStyle(document.querySelector('.selected .goal-box')).borderColor;
 const parts=document.querySelectorAll('.related .goal-box, .related .task-anchor, path.linked');
 return document.querySelectorAll('path.linked').length===3 &&
  document.querySelectorAll('.related').length===3 &&
  [...parts].every(el=>getComputedStyle(el)[el.matches('path')?'stroke':'borderColor']===color)})()''')
click('[aria-label="Show Workshop in task tree"]')
wait('document.activeElement.getAttribute("aria-label")==="Workshop"')
print('PASS: move and reorder goals and projects, link from either handle, undo, reload and reveal source')

# Long links should clear the intervening layer, independent of the project list.
js('localStorage.clear()')
load([task('Project '+str(i)) for i in range(10)])
def goal(name, level=1, parents=(), projects=()):
 return dict(id=name,title=name,level=level,parents=parents,projects=projects)
project_key = json.dumps(['main','Project 0'],separators=(',',':'))
js('localStorage.setItem("branchfold.goals.v1",JSON.stringify(arguments[0]))', [
 goal('Research'),goal('Teaching'),goal('Income',projects=[project_key]),
 goal('Lecture',2,['Teaching']),goal('Paper',2,['Research'])])
click('.goals-trigger')
wait('document.querySelectorAll(".goal-connections path[d]").length===3')
def bounds():
 return js('''const path=[...document.querySelectorAll('.goal-connections path')].find(p=>p.getAttribute('d').includes('H'));
 const middle=document.querySelectorAll('[data-layer="2"] [data-vertex]');
 const y=Number(path.getAttribute('d').split(' H')[0].split(',').at(-1));
 return [path.ownerSVGElement.getBoundingClientRect().top+y, middle[1].getBoundingClientRect().bottom]''')
(ARTIFACTS/'goal-local.png').write_bytes(base64.b64decode(req('/screenshot')))
bottom, middle = bounds()
assert middle < bottom < middle+26,(bottom,middle)
click('[aria-label="Connect Research"]')
keys('\ue00c')
click('[data-layer="1"] .goal-box')
assert js('return getComputedStyle(document.querySelector(".goal-box")).borderLeftWidth')=='3px'
button('Auto-layout')
assert (layer_titles(1).index('Research') < layer_titles(1).index('Teaching')) == (layer_titles(2).index('Paper') < layer_titles(2).index('Lecture'))
assert layer_titles(1)[-1]=='Income'
assert js('return document.querySelector(".goal-head [aria-pressed]").getAttribute("aria-pressed")')=='false'
wait('document.querySelector(".goal-canvas.centered")')
centers=js('''return [...document.querySelectorAll('.goal-cards')].map(el=>{const r=el.getBoundingClientRect();return r.top+r.height/2})''')
assert max(centers)-min(centers)<2,centers
(ARTIFACTS/'goal-centered.png').write_bytes(base64.b64decode(req('/screenshot')))
button('Align to top')
tops=js('return [...document.querySelectorAll(".goal-cards")].map(el=>el.getBoundingClientRect().top)')
assert max(tops)-min(tops)<2,tops
pointer_actions([point_to('[aria-label="Move or connect Research"]'), {'type':'pointerDown','button':0},
                 {'type':'pointerMove','origin':'pointer','duration':120,'x':24,'y':8}])
wait('document.querySelector("[data-goal-delete]")')
assert not js('return document.querySelector(".goal-guide")')
pointer_actions([point_to('[data-goal-delete]'),{'type':'pointerUp','button':0}])
assert 'Research' not in layer_titles(1)
click('.goal-head [aria-label="Undo"]')
assert 'Research' in layer_titles(1)
click('[data-layer="2"] .goal-box')
keys('\ue007',('\ue008','\ue007'),*'Sibling','\ue007')
assert layer_titles(2)[1]=='Sibling',layer_titles(2)
print('PASS: local routing, crossing reduction, centered view, goal deletion, undo and Shift+Enter')

# The pending layer must stay compact next to a tall project stack in both alignments.
keys('\ue00c')
click('.add-level')
for _ in range(2):
 heights=js('return [...document.querySelectorAll(".goal-form input, .goal-form button")].map(el=>el.offsetHeight)')
 assert len(heights)==3 and all(20<h<60 for h in heights),heights
 button('Align to top')
click('.goal-form input')
keys(*'Conference','\ue007')
drag_queue('[aria-label="Connect Research"]','[aria-label="Move or connect Conference"]')
wait('document.querySelector(".related [aria-label=\'Connect Conference\']")')
assert js('return [...document.querySelectorAll("path.linked")].some(el=>el.getAttribute("d").includes("H"))')
req('/refresh',{})
wait('document.querySelector(".goals-trigger")')
click('.goals-trigger')
wait('document.querySelector(".goal-canvas.centered")')
click('[aria-label="Move or connect Conference"] + .goal-box')
assert el('.related [aria-label="Connect Research"]')
print('PASS: compact new layer form, cross-layer goal drag, reload and default centering')

# Real pointer drags, including the inverse actions when all finished work is shown.
js('localStorage.clear()')
load([{**task('Done', {**task('Step'), 'done':True}), 'done':True}, task('Next', task('Later'))])
def drop_action(title, action):
 pointer_actions([point_to('[aria-label="Node control '+title+'"]'), {'type':'pointerDown','button':0},
                  {'type':'pointerMove','origin':'pointer','duration':100,'x':28,'y':7}])
 target='[data-task-drop="'+action+'"]'
 assert el(target)
 if action in ('archive', 'hide'): assert not js('return document.querySelector(arguments[0])','[data-task-drop="'+('hide' if action=='archive' else 'archive')+'"]')
 if action=='archive': (ARTIFACTS/'archive-drag.png').write_bytes(base64.b64decode(req('/screenshot')))
 pointer_actions([point_to(target),{'type':'pointerUp','button':0}])
assert not js('return document.querySelector("[data-row-id=Later]")')
drop_action('Step','hide')
assert stored()[0]['children'][0]['metadata']['hidden']
assert not js('return document.querySelector("[data-row-id=Step]")')
drop_action('Done','archive')
assert stored()[0]['metadata']['archived']
req('/refresh',{})
wait('document.querySelector("[data-row-id=Later]")')
assert not js('return document.querySelector("[data-row-id=Done]")')
click('.settings-trigger')
for i in [0,1]:
 js('const select=document.querySelectorAll(".finished-work select")[arguments[0]]; select.value="show"; select.dispatchEvent(new Event("change",{bubbles:true}))',i)
(ARTIFACTS/'archive-settings.png').write_bytes(base64.b64decode(req('/screenshot')))
click('.settings-heading button')
assert js('return document.querySelectorAll(".visibility-tag").length')==2
click('.goals-trigger')
assert js('return document.querySelectorAll(".goal-project").length')==1
click('.goals-trigger')
drop_action('Step','hide')
drop_action('Done','archive')
assert 'metadata' not in stored()[0] and 'metadata' not in stored()[0]['children'][0]
print('PASS: archive, hide, restore, goal exclusion and first visible project on reload')

js('localStorage.clear()')
for done in [False, True]:
 solo = {**task('Solo'), 'done':done}
 load([solo])
 drop_action('Solo','archive')
 assert stored() == [{**solo, 'metadata':{'archived':True}}]
 assert not js('return document.querySelector("[data-row-id=Solo]")')
 button('Undo')
 assert stored() == [solo]
print('PASS: checked and unchecked leaf projects offer Archive only and undo preserves completion')

# Capture real PDF downloads from the drag dock and the settings panel.
def watch_pdf_downloads():
 js('''const create = URL.createObjectURL;
 URL.createObjectURL = blob => { window.pdfBlob = blob; return create(blob) };
 HTMLAnchorElement.prototype.click = function(){window.pdfName = this.download}''')
 return stored()
js('localStorage.clear()')
load([task('Research', task('Proposal', {**task('文献综述'), 'done':True, 'tool':'Obsidian',
      'metadata':{'queueDate':'2026-12-18','hidden':True}}), task('Review')),
      {**task('Courses', task('Homework')), 'done':True, 'metadata':{'archived':True}}])
before = watch_pdf_downloads()
def capture_pdf(scope, name):
 wait('window.pdfName')
 assert js('return window.pdfName') == 'branchfold-'+name+'.pdf'
 assert js('return window.pdfBlob.type') == 'application/pdf'
 data = req('/execute/async',{'script':'''const done = arguments[0], reader = new FileReader();
 reader.onload = () => done(reader.result.split(',')[1]); reader.readAsDataURL(window.pdfBlob);
 window.pdfName = null;''','args':[]})
 pdf = base64.b64decode(data)
 assert pdf.startswith(b'%PDF-') and pdf.rstrip().endswith(b'%%EOF')
 (ARTIFACTS/(scope+'.pdf')).write_bytes(pdf)
 assert stored() == before
drop_action('Proposal','pdf')
capture_pdf('subtree','Proposal')
drop_action('Research','pdf')
capture_pdf('project','Research')
click('.settings-trigger')
click('.pdf-export button')
capture_pdf('workspace','Main')
print('PASS: drag to PDF for project and subtree, whole workspace PDF and unchanged source')
# A folded project with enough entries to force page breaks and a long title.
click('.settings-heading button')
js('localStorage.clear()')
load([task('Application', *[task('Task %02d' % i, task('Read the project brief %02d' % i)) for i in range(20)]),
      task('Project B', task('Long label ' + 'abcde'*36), task('Last task'))])
before = watch_pdf_downloads()
click('.settings-trigger')
click('.pdf-export button')
capture_pdf('pages','Main')
print('PASS: multi-page PDF from folded and expanded projects')

# Two workspaces share a goal and a root ID. Each file must stand on its own.
js('localStorage.clear()')
load([task('Paper', {**task('Read'), 'metadata': {'queueDate':'2026-12-18'}})])
js('''localStorage.setItem('branchfold.workspaces.v1', JSON.stringify({active:'main',spaces:[{id:'main',name:'Research'},{id:'two',name:'Home'}]}));
localStorage.setItem('branchfold.tree.v1:two',JSON.stringify({version:1,nodes:[{...arguments[0],id:'Paper'}]}));
localStorage.setItem('branchfold.goals.v1',JSON.stringify([
 {id:'1',title:'Learn',level:1,parents:[],projects:['main','two'].map(id=>JSON.stringify([id,'Paper']))},
 {id:'2',title:'Unlinked',level:1,parents:[],projects:[]}
]));''', task('Private'))
req('/refresh',{})
wait('document.querySelector(".settings-trigger")')
js('''const create=URL.createObjectURL;
URL.createObjectURL=blob=>{window.exportedBlob=blob;return create(blob)};
HTMLAnchorElement.prototype.click=function(){window.downloadName=this.download}''')
def download_plan(label, filename):
 button('Export '+label)
 assert js('return window.downloadName') == 'branchfold-'+filename
 return req('/execute/async',{'script':'const done=arguments[0];window.exportedBlob.text().then(done);','args':[]})
single = download_plan('Markdown','Research.md')
assert 'Learn' in single and 'queueDate' in single and 'Unlinked' not in single and 'Private' not in single
click('.settings-trigger')
for toggle in ['Include ancestor goals','Include queue']:
 js('Array.from(document.querySelectorAll(".files label")).find(l=>l.textContent===arguments[0]).click()',toggle)
filtered = download_plan('JSON','Research.json')
assert 'Learn' not in filtered and 'queueDate' not in filtered and 'Read' in filtered
click('.settings-trigger')
js('''for (const box of document.querySelectorAll('.files input[type=checkbox]')) box.click();
const s=document.querySelector('select[aria-label="Export scope"]');
s.value="all";s.dispatchEvent(new Event("change",{bubbles:true}))''')
files = [('md', 'Markdown import', download_plan('Markdown','all-workspaces.md')),
         ('json', 'JSON backup', download_plan('JSON','all-workspaces.json'))]
for ext, label, content in files:
 assert all(value in content for value in ['Learn','Private','Unlinked','queueDate'])
 path = ARTIFACTS / ('all-workspaces.' + ext)
 path.write_text(content)
 js('localStorage.clear()')
 load([task('Before')])
 for action in ['Cancel import', 'Replace all workspaces']:
  text('input[aria-label="'+label+'"]', str(path))
  wait('document.querySelector(".import-preview")')
  assert 'Goals: 2 · Queue entries: 1' in js('return document.querySelector(".import-preview").textContent')
  assert stored()[0]['title']=='Before'
  button(action)
 wait('document.querySelector("input[data-node-id]")?.value==="Paper"')
 req('/refresh',{})
 wait('document.querySelector("input[data-node-id]")?.value==="Paper"')
 assert js('return JSON.parse(localStorage.getItem("branchfold.tree.v1:two")).nodes[0].title')=='Private'
 assert len(js('return JSON.parse(localStorage.getItem("branchfold.goals.v1"))[0].projects'))==2
 assert stored()[0]['children'][0]['metadata']['queueDate']=='2026-12-18'
print('PASS: single and all-workspace exports, optional goals and queue, cancel and restore MD and JSON')

js('localStorage.clear()')
load([task('Thesis', task('Chapter', task('Revise')))])
click('.queue-trigger')
drag_queue('[data-row-id="Revise"] .node-control', first+' time')
drop_action('Thesis', 'tag')
wait('document.querySelector(".tool-popover input") === document.activeElement')
keys(*'Research', '\ue007')
wait('document.querySelector(".queue-tag")?.textContent==="#Research"')
assert stored()[0]['metadata']=={'queueTag':'Research'}
assert 'queueTag' not in stored()[0]['children'][0]['children'][0]['metadata']
keys('\ue015')  # Down from the tagged root in navigation mode
wait('document.activeElement.dataset.rowId==="Chapter"')
keys('q')
wait('document.querySelector(".tool-popover input") === document.activeElement')
keys(*'Methods', '\ue007')
def queue_tags():
 return js('return [...document.querySelectorAll(".queue-tag")].map(t=>t.textContent)')
assert queue_tags()==['#Research','#Methods']
req('/refresh',{})
wait('document.querySelector(".queue-trigger")')
click('.queue-trigger')
assert queue_tags()==['#Research','#Methods']
(ARTIFACTS/'inherited-tags.png').write_bytes(base64.b64decode(req('/screenshot')))
drop_action('Thesis','tag')
button('Remove tag')
assert queue_tags()==['#Methods']
button('Undo')
assert queue_tags()==['#Research','#Methods']
print('PASS: inherited queue tags via drag and Q, reload, removal and undo')

# A deadline and a work date point to the same source task, with separate ordering.
js('localStorage.clear()')
load([task('Application',task('Submit')),task('Slides')])
click('.deadline-trigger')
third = '.queue-day:nth-child(3)'
drag_queue('[data-row-id="Application"] .node-control',second+' time')
assert js('return document.querySelectorAll(".task-deadline").length')==2
assert js('return document.querySelector("[data-row-id=Submit] .task-deadline").title.endsWith(document.querySelector(arguments[0]).dateTime)', second+' time')
assert 'metadata' not in stored()[0]['children'][0]
(ARTIFACTS/'task-deadline.png').write_bytes(base64.b64decode(req('/screenshot')))
button('Remove deadline for Application')
assert not js('return document.querySelector(".task-deadline")')
drag_queue('[data-row-id="Submit"] .node-control',second+' time')
assert queued(second)==['Submit']
deadline = js('return document.querySelector(arguments[0]).dateTime', second+' time')
assert stored()[0]['children'][0]['metadata']=={'deadlineDate':deadline,'deadlineOrder':1}
assert js('return document.querySelector("[data-row-id=Submit] .task-deadline").title')=='Due '+deadline
click('.queue-trigger')
assert not js('return document.querySelector(".queue-link")')
def preview_deadline(handle, target):
 before=js('return document.querySelector(arguments[0]).getBoundingClientRect().y',target)
 pointer_actions([point_to(handle), {'type':'pointerDown','button':0}, point_to(target)])
 wait('document.querySelector(".due-marker")')
 assert js('return document.querySelector(".due-day").dataset.queueDay') == deadline
 assert js('return document.querySelector(".due-hint").textContent.includes(arguments[0])',deadline)
 assert js('return document.querySelector(arguments[0]).getBoundingClientRect().y',target)==before
preview_deadline('[data-row-id="Submit"] .node-control',third+' time')
assert js('return document.querySelector(".due-hint strong").textContent')=='After deadline'
(ARTIFACTS/'deadline-preview.png').write_bytes(base64.b64decode(req('/screenshot')))
pointer_actions([{'type':'pointerUp','button':0}])
assert queued(third)==['Submit']
assert not js('return document.querySelector(".due-marker")')
preview_deadline('.queue-handle',first+' time')
assert not js('return document.querySelector(".due-hint strong")')
pointer_actions([{'type':'pointerUp','button':0}])
assert queued(first)==['Submit']
work_date=stored()[0]['children'][0]['metadata']['queueDate']
before=stored()
click('.queue-options input')
assert js('return document.querySelector(".queue-item .queue-due").dateTime')==deadline
assert queued(first)==['Submit'] and queued(second)==['Submit']
assert not js('return document.querySelector(".queue-deadlines .queue-handle, .queue-deadlines .queue-remove")')
assert stored()==before
(ARTIFACTS/'queue-show-deadlines.png').write_bytes(base64.b64decode(req('/screenshot')))
req('/refresh',{})
wait('document.querySelector(".deadline-trigger")')
click('.queue-trigger')
assert js('return document.querySelector(".queue-options input").checked')
assert queued(second)==['Submit']
click('.queue-options input')
assert queued(second)==[] and queued(first)==['Submit']
assert stored()==before
click('.deadline-trigger')
assert queued(second)==['Submit']
drag_queue('.queue-handle',third+' time')
assert queued(third)==['Submit']
button('Remove deadline for Submit')
assert stored()[0]['children'][0]['metadata']=={'queueDate':work_date,'queueOrder':1}
button('Undo')
assert queued(third)==['Submit']
for width in [320,375,580,650,760]:
 req('/window/rect', {'width':width,'height':800})
 assert js('return document.documentElement.scrollWidth<=innerWidth'),width
click('.queue-trigger')
click('.queue-options input')
# Firefox may clamp the desktop window to 500px. Constrain the editor as well.
for width in [320,375,760,1200]:
 js('document.querySelector("main").style.width = arguments[0] + "px"',width)
 req('/window/rect', {'width':width,'height':800})
 assert js('return [...document.querySelectorAll(".time-queue,.queue-options,.queue-days")].every(el=>el.scrollWidth<=el.clientWidth)'),width
print('PASS: show deadlines in Queue, reload, independent dates and narrow layouts')
print('PASS: drag deadlines, due markers and late indication, separate rescheduling, reload, undo and narrow layouts')

js('document.querySelector("main").style.width=""')
assert js('return getComputedStyle(document.querySelector(".task-deadline path")).strokeWidth === getComputedStyle(document.querySelector(".workspace .anchor-leaf")).strokeWidth')
click('.settings-trigger')
for mode in ['hide','days']:
 js('const s=document.querySelector(".deadline-setting select");s.value=arguments[0];s.dispatchEvent(new Event("change",{bubbles:true}))',mode)
 assert js('return document.querySelector(".task-deadline")?.textContent ?? null') == (None if mode=='hide' else '2 days left')
click('.settings-heading button')
for trigger in ['.queue-trigger','.deadline-trigger']:
 if trigger=='.deadline-trigger': click(trigger)
 click('.queue-resize')
 assert js('return !!document.querySelector(".queue-page") && !document.querySelector(".workspace").getClientRects().length')
 assert js('return document.querySelector(".time-queue").clientWidth>800')
 assert js('''const line=document.querySelector('.queue-today-line');
 return line.offsetHeight===6 && line.closest('.queue-day').querySelector('time[aria-current]')!==null''')
 (ARTIFACTS/(trigger[1:]+'-page.png')).write_bytes(base64.b64decode(req('/screenshot')))
 click('.queue-resize')
 assert js('return !!document.querySelector(".workspace").getClientRects().length')
print('PASS: flag stroke, deadline display settings and both full-page queues')

# Gantt uses existing visible rows and edits Queue and planned end independently.
def iso(n):
 return (datetime.date.today()+datetime.timedelta(days=n)).isoformat()
def plan(name,due,start=None,end=None):
 fields={'deadlineDate':iso(due),'deadlineOrder':2}
 if start is not None: fields['queueDate']=iso(start)
 if end is not None: fields['plannedEndDate']=iso(end)
 return dict(task(name),metadata=fields)
js('localStorage.clear()')
req('/window/rect', {'width':1260, 'height':850})
load([task('Workshop',plan('Draft abstract',6,0,4),plan('Review slides',8,3),plan('Send invitations',5)),
      task('Thesis',plan('Revise introduction',7,1,8),dict(task('Read'),metadata={'queueDate':iso(0)}))])
js('localStorage.setItem("branchfold.workspaces.v1",JSON.stringify({active:"main",spaces:[{id:"main",name:"Research"},{id:"other",name:"Courses"}]}))')
js('localStorage.setItem("branchfold.tree.v1:other",JSON.stringify({version:1,nodes:arguments[0]}))',[task('Statistics',plan('Problem set',9,2,7))])
req('/refresh',{})
wait('document.querySelector(".gantt-trigger")')
click('.gantt-trigger')
def aligned(count):
 assert js('''const rows=[...document.querySelectorAll(".row-shell")];return rows.length===arguments[0] && rows.every(row=>{
 const a=row.querySelector(".node").getBoundingClientRect(), b=row.querySelector(".gantt-track").getBoundingClientRect();
 const guide=row.querySelector(".gantt-junction").getBoundingClientRect();
 return Math.abs(guide.right-b.left)<1 && Math.abs(guide.y+guide.height/2-b.y-b.height/2)<1 &&
 Math.abs(a.y+a.height/2-b.y-b.height/2)<1 && Math.abs(b.x-document.querySelector(".time-header").getBoundingClientRect().x)<1})''', count)
def current_line():
 assert js('''const line=document.querySelector('.gantt-current').getBoundingClientRect();
 const tracks=document.querySelectorAll('.gantt-track'), period=document.querySelector('.time-lower .today').getBoundingClientRect();
 const d=new Date(), progress=(d.getHours()*60+d.getMinutes())/1440;
 return Math.abs(line.left+line.width/2-period.left-period.width*progress)<1 && Math.abs(line.top-tracks[0].getBoundingClientRect().top)<1 &&
 line.bottom>=tracks[tracks.length-1].getBoundingClientRect().bottom-1''')
aligned(5)
current_line()
assert js("""return [...document.querySelectorAll('.time-scale strong')].every((label,i)=>{
 const a=label.getBoundingClientRect(), b=document.querySelectorAll('.time-header > div')[i].getBoundingClientRect();
 return Math.abs(a.y+a.height/2-b.y-b.height/2)<1})""")
js('document.querySelector(".time-header").scrollLeft=9999')
wait('document.querySelector(".time-locate.left")')
click('.time-locate')
wait('!document.querySelector(".time-locate")')
js('document.querySelector(".time-header").scrollLeft=0')
wait('document.querySelector(".time-locate.right")')
click('.time-locate')
wait('!document.querySelector(".time-locate")')
def scale_positions():
 return js("""return [...document.querySelectorAll('.time-scale button')].map(button=>{
 const r=button.getBoundingClientRect(); return [r.x,r.y]})""")
positions=scale_positions()
for action,units in [('Finer scale',('Hour','Quarter hour')), ('Coarser scale',('Hour','Day','Week','Month')),
                     ('Finer scale',('Week','Day'))]:
 for unit in units:
  button(action)
  assert js('return document.querySelector(".time-lower .today").dataset.scale')==unit
  assert scale_positions()==positions,unit
button('Today')
print('PASS: aligned scale labels, locate current time in both directions and fine scales')
assert js("""const root=getComputedStyle(document.documentElement);
return [['.gantt-current','--path'],['.gantt-deadline','--flag']].every(([sel,key])=>{
 const marker=getComputedStyle(document.querySelector(sel)), probe=document.createElement('span');
 probe.style.color=root.getPropertyValue(key);document.body.append(probe);
 const color=getComputedStyle(probe).color;probe.remove();
 return marker.backgroundColor===color && marker.width==='6px';
})""")
assert not js('''return document.querySelector('[data-track="Send invitations"] .gantt-grip, [data-track="Review slides"] .gantt-grip.end')''')
(ARTIFACTS/'gantt.png').write_bytes(base64.b64decode(req('/screenshot')))
click('[data-row-id="Thesis"] .node-control')
aligned(7)
click('[data-row-id="Workshop"] .node-control')
aligned(4)
click('[data-row-id="Workshop"] .node-control')
aligned(7)
def resize_bar(selector,n):
 dx=round(js('return document.querySelector(".time-lower button").getBoundingClientRect().width')*n)
 pointer_actions([{'type':'pointerMove','origin':js('return document.querySelector(arguments[0])',selector),'duration':0,'x':0,'y':0},
  {'type':'pointerDown','button':0},{'type':'pointerMove','origin':'pointer','duration':150,'x':dx,'y':0},{'type':'pointerUp','button':0}])
def first_plan():
 return stored()[0]['children'][0]['metadata']
resize_bar('.gantt-grip.start',1)
assert first_plan()['queueDate']==iso(1),first_plan()
resize_bar('.gantt-grip.end',-1)
assert first_plan()['plannedEndDate']==iso(3) and first_plan()['deadlineDate']==iso(6),first_plan()
button('Undo')
assert first_plan()['plannedEndDate']==iso(4) and first_plan()['queueDate']==iso(1)
click('.gantt-grip.end')
assert js('return document.activeElement.matches(".gantt-grip.end") && !document.querySelector(".gantt-field")')
keys('\ue014')
assert first_plan()['plannedEndDate']==iso(5) and first_plan()['queueDate']==iso(1)
keys(('\ue009','z'))
assert first_plan()['plannedEndDate']==iso(4)
click('[data-track="Draft abstract"] .gantt-add')
click('.gantt-field button:nth-child(2)')
wait('document.querySelector(".gantt-field input")')
js('''for(const [type,value] of [['date',arguments[0]],['time','16:45']]){
 const input=document.querySelector('.gantt-field input[type='+type+']');
 Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,value);
 input.dispatchEvent(new Event('input',{bubbles:true}));}''',iso(5))
click('.gantt-field .primary')
assert first_plan()['plannedEndDate']==iso(5) and first_plan()['plannedEndTime']=='16:45' and first_plan()['deadlineDate']==iso(6),first_plan()
print('PASS: Gantt alignment, dragging, time entry, undo and Queue dates')
saved_plan=stored()
bar='[data-track="Draft abstract"] .gantt-bar'
click(bar)
keys('\ue012')
assert first_plan()['queueDate']==iso(0) and first_plan()['plannedEndDate']==iso(4)
keys(('\ue009','z'))
assert stored()==saved_plan
resize_bar(bar,1)
assert first_plan()['queueDate']==iso(2) and first_plan()['plannedEndDate']==iso(6)
assert first_plan()['plannedEndTime']=='16:45' and first_plan()['deadlineDate']==iso(6)
keys(('\ue009','z'))
assert stored()==saved_plan
pointer_actions([{'type':'pointerMove','origin':js('return document.querySelector(arguments[0])',bar),'x':-60,'y':0},
 {'type':'pointerDown','button':0},{'type':'pointerMove','origin':'pointer','duration':150,'x':72,'y':0}])
assert js('return document.querySelector(".gantt-lane output").textContent.includes(" – ")')
keys('\ue00c')
pointer_actions([{'type':'pointerUp','button':0}])
assert stored()==saved_plan and not js('return document.querySelector(".gantt-lane output")')
print('PASS: solid markers, circle selection, interval arrows, drag, undo and Escape')
click(bar)
keys('\ue003')
assert first_plan()=={'deadlineDate':iso(6),'deadlineOrder':2},first_plan()
assert not js('''return document.querySelector('[data-track="Draft abstract"] .gantt-grip')''')
keys(('\ue009','z'))
assert stored()==saved_plan
print('PASS: current period, deadline-only row, Backspace interval removal and undo')
def daycell(n):
 return '.time-lower [data-date="'+iso(n)+'"][data-scale="Day"]'
def link_points(selector,a,b,cancel=False):
 def point(index):
  return js("""const i=document.querySelector(arguments[1]).dataset.period;
  return document.querySelector(arguments[0]+' [data-point="'+i+'"]')""",selector,daycell(index) if isinstance(index,int) else index)
 pointer_actions([{'type':'pointerMove','origin':point(a),'x':0,'y':0},{'type':'pointerDown','button':0},
   {'type':'pointerMove','origin':point(b),'duration':150,'x':0,'y':0}])
 if a!=b:
  assert js('return !!document.querySelector(".gantt-bar.drawing")')
 if cancel: keys('\ue00c')
 pointer_actions([{'type':'pointerUp','button':0}])
project='[data-track="Workshop"]'
link_points(project,1,1)
assert stored()==saved_plan
link_points(project,1,3,cancel=True)
assert stored()==saved_plan
link_points(project,1,3)
assert stored()[0]['metadata']['queueDate']==iso(1) and stored()[0]['metadata']['plannedEndDate']==iso(2)
button('Undo')
assert stored()==saved_plan
link_points(project,3,1)
assert stored()[0]['metadata']=={'queueDate':iso(1),'queueOrder':first_plan()['queueOrder']+1,'plannedEndDate':iso(2)}, stored()[0]
assert js("""const rect=s=>document.querySelector(s).getBoundingClientRect();
const start=rect('[data-track="Workshop"] .gantt-grip.start'), end=rect('[data-track="Workshop"] .gantt-grip.end');
return Math.abs(start.x+start.width/2-rect(arguments[0]).left)<1 && Math.abs(end.x+end.width/2-rect(arguments[1]).right)<1""",daycell(1),daycell(2))
keys(('\ue009','z'))
assert stored()==saved_plan
button('Descendant intervals')
assert js("""return document.querySelectorAll('[data-track="Workshop"] .gantt-descendant').length""")==1
print('PASS: direct square drags in both directions, click and Escape cancellation, atomic undo and descendant intervals')
def wheel(selector,delta):
 return js('''const strip=document.querySelector('.time-header'), x=strip.scrollLeft;
 document.querySelector(arguments[0]).dispatchEvent(new WheelEvent('wheel',{shiftKey:true,deltaY:arguments[1],cancelable:true,bubbles:true}));
 return strip.scrollLeft-x''',selector,delta)
assert wheel('.time-upper',10)>wheel('.time-lower',10)>0
button('Today')
def combine_days():
 pointer_actions([{'type':'pointerMove','origin':js('return document.querySelector(arguments[0])',daycell(2)),'x':0,'y':0},
  {'type':'pointerDown','button':0},{'type':'pointerMove','origin':js('return document.querySelector(arguments[0])',daycell(3)),'duration':200,'x':0,'y':0},{'type':'pointerUp','button':0}])
combine_days()
wait('document.querySelector(".time-lower [data-combined]")')
assert js('return document.querySelectorAll(".time-lower .period").length===41')
click('.time-lower [data-combined]')
wait('!document.querySelector(".time-lower [data-combined]")')
click(daycell(1))
assert not js('return document.querySelector("[data-scale=Hour]")')
pointer_actions([{'type':'pointerMove','origin':js('return document.querySelector(arguments[0])',daycell(1)),'x':0,'y':0},
 {'type':'pointerDown','button':0},{'type':'pause','duration':620},{'type':'pointerUp','button':0}])
wait('document.querySelectorAll("[data-scale=Hour]").length===24')
pointer_actions([{'type':'pointerMove','origin':js('return document.querySelectorAll("[data-scale=Hour]")[2]'),'x':0,'y':0},
 {'type':'pointerDown','button':0},{'type':'pause','duration':620},{'type':'pointerUp','button':0}])
wait(r'document.querySelectorAll("[data-scale=Hour]").length===23 && document.querySelectorAll("[data-scale=\"Quarter hour\"]").length===4')
aligned(7)
assert js('''return new Set([0,1,2].map(n=>getComputedStyle(document.querySelector('.time-lower [data-depth="'+n+'"]')).borderBottomColor)).size===3''')
(ARTIFACTS/'gantt-detail.png').write_bytes(base64.b64decode(req('/screenshot')))
assert stored()==saved_plan
link_points(project,'.time-lower [data-scale="Quarter hour"][title*="02:15"]','.time-lower [data-scale="Quarter hour"][title*="02:45"]')
drawn=stored()[0]['metadata']
assert drawn['queueTime']=='02:15' and drawn['plannedEndTime']=='02:45' and drawn['plannedEndDate']==drawn['queueDate']==iso(1),drawn
resize_bar(project+' .gantt-bar',-1)
shifted=stored()[0]['metadata']
assert shifted['queueTime']=='02:00' and shifted['plannedEndTime']=='02:30',shifted
button('Undo')
assert stored()[0]['metadata']==drawn
button('Undo')
assert stored()==saved_plan
resize_bar('.gantt-grip.start',1.5)
assert first_plan()['queueTime']=='01:30',first_plan()
button('Undo')
assert stored()==saved_plan
click('.time-lower [data-scale="Quarter hour"][title*="02:30"] .task-anchor')
wait('document.querySelectorAll("[data-scale=Hour]").length===24')
click('.time-lower [data-scale="Hour"][title*="03:00"] span:last-child')
wait('!document.querySelector(".time-expanded, [data-scale=Hour]")')
assert stored()==saved_plan
print('PASS: clicking an expanded period circle or label folds the immediate parent')
button('Today')
click('.time-upper .today')
assert js('return [...document.querySelectorAll(".time-scale strong")].map(x=>x.textContent).join(" / ")==="Week / Day"')
time.sleep(.6)
double_tab('.time-upper .today')
wait('[...document.querySelectorAll(".time-scale strong")].map(x=>x.textContent).join(" / ")==="Month / Week"')
assert not js('return document.querySelector(".time-expanded")')
click('.time-lower .today')
assert js('return [...document.querySelectorAll(".time-scale strong")].map(x=>x.textContent).join(" / ")==="Month / Week"')
time.sleep(.6)
pointer_actions([{'type':'pointerMove','origin':js('return document.querySelector(".time-lower .today")'),'x':0,'y':0},
 {'type':'pointerDown','button':0},{'type':'pause','duration':620},{'type':'pointerUp','button':0}])
wait('document.querySelector(".time-expanded") && document.querySelector(".time-lower .today").dataset.scale==="Day"')
assert js('return [...document.querySelectorAll(".time-scale strong")].map(x=>x.textContent).join(" / ")==="Month / Week"')
double_tab('.time-lower .today')
wait('[...document.querySelectorAll(".time-scale strong")].map(x=>x.textContent).join(" / ")==="Week / Day"')
assert not js('return document.querySelector(".time-expanded")')
assert stored()==saved_plan
print('PASS: single clicks keep scale and double-clicks zoom in opposite directions')
button('Today')
click('.gantt-trigger')
assert js('return !document.querySelector(".gantt-track")')
click('.queue-trigger')
assert js('return [...document.querySelectorAll(".queue-day:nth-child(2) .queue-link")].some(x=>x.textContent.includes("Draft abstract"))')
req('/refresh',{})
wait('document.querySelector(".gantt-trigger")')
click('.gantt-trigger')
assert first_plan()['plannedEndTime']=='16:45'
print('PASS: local day and quarter expansion, scale transitions, merging, Shift wheel, time drag, undo, reload')
# Deep, variable height rows use the same timeline origin and scrolling container.
branch=plan('Draft',2,0,1)
for n in range(9):
 branch=dict(task('Level '+str(n),branch),tools=['Notion','VSCode','ChatGPT'])
branch['metadata']={'deadlineDate':iso(4)}
load([branch]+[task('Extra '+str(i)) for i in range(20)])
click('.gantt-trigger')
aligned(30)
js('document.querySelector(".tree-scroll").scrollTop=145')
aligned(30)
current_line()
assert js('''const [parent,r]=[...document.querySelectorAll('.gantt-deadline')].map(e=>e.getBoundingClientRect());
const top=document.querySelector('.gantt-track').getBoundingClientRect();
if (Math.abs(parent.top-top.top)>1 || parent.bottom<r.bottom || Math.abs(parent.right-r.right-144)>1) return false;
const b=document.querySelector('[data-track="Draft"]').getBoundingClientRect();
const d=document.querySelector('.time-lower [data-date="'+arguments[0]+'"]').getBoundingClientRect();
return Math.abs(r.x+r.width/2-d.right)<1 && Math.abs(r.y+r.height/2-b.y-b.height/2)<1''',iso(2))
for size in (360,600,820,1200):
 req('/window/rect',{'width':size,'height':800})
 aligned(30)
 current_line()
 assert js('return document.documentElement.scrollWidth<=innerWidth')
print('PASS: deep row alignment after scrolling and resizing')

# Branch cues belong to the visible tree, even when a parent has no dates.
load([dict(task('Launch',dict(task('Design',plan('Sketch',3,1,2)),metadata={'queueDate':iso(0),'plannedEndDate':iso(3)}),
                task('Publish')),metadata={'queueDate':iso(0),'plannedEndDate':iso(4)}),task('Undated')])
click('.gantt-trigger')
aligned(5)
assert js('''const tracks=[...document.querySelectorAll(".gantt-track")];
 const [root,parent,leaf]=tracks.map(row=>row.querySelector(".gantt-bar")?.offsetHeight);
 const marks=tracks.map(row=>parseFloat(getComputedStyle(row.previousElementSibling,"::after").left));
 return root>parent && parent>leaf && marks[0]<marks[1] && marks[1]<marks[2] && marks[3]===marks[1] && marks[4]===marks[0] &&
 !tracks[4].querySelector(".gantt-bar,.gantt-grip")''')
js('document.querySelector("[data-row-id=Publish]").focus()')
assert js('''const branch=document.querySelector("[data-row-id=Design]").closest(".branch");
 const stem=branch.querySelector(".gantt-stem"), active=document.querySelector("[data-track=Publish]");
 return stem.offsetHeight===branch.offsetHeight && getComputedStyle(stem).color===getComputedStyle(active.previousElementSibling).color &&
 getComputedStyle(active,"::before").backgroundColor===getComputedStyle(document.querySelector("[data-row-id=Publish]")).backgroundColor''')
click('[data-row-id=Design] .node-control')
aligned(4)
assert js('return document.querySelector(".gantt-stem").offsetHeight===document.querySelector("[data-track=Design]").offsetHeight+6')
print('PASS: Gantt hierarchy, selected path, folded branch and undated root')

# A quarter hour is narrower than the two endpoint circles at day scale.
load([dict(task('Brief'),metadata={'queueDate':iso(0),'queueTime':'09:15','plannedEndDate':iso(0),'plannedEndTime':'09:30'})])
click('.gantt-trigger')
click('.gantt-bar')
assert js('return document.activeElement.matches(".gantt-bar")')
resize_bar('.gantt-bar',1)
assert stored()[0]['metadata']=={'queueDate':iso(1),'queueTime':'09:15','plannedEndDate':iso(1),'plannedEndTime':'09:30','queueOrder':1}
for side in ('start','end'):
 click('.gantt-grip.'+side)
 assert js('return document.activeElement.matches(arguments[0]) && !document.querySelector(".gantt-field")','.gantt-grip.'+side)
print('PASS: short interval and both handles remain separately selectable')

# Computed views route edits back to their source even with repeated task IDs.
js('localStorage.clear()')
load([dict(task('Paper',dict(task('Draft'),metadata={'deadlineDate':iso(1)}),task('Slides')),metadata={'deadlineDate':iso(2)})])
js('localStorage.setItem("branchfold.workspaces.v1",JSON.stringify({active:"main",spaces:[{id:"main",name:"Research"},{id:"other",name:"Home"}]}))')
js('localStorage.setItem("branchfold.tree.v1:other",JSON.stringify({version:1,nodes:[arguments[0]]}))',
   dict(task('Paper'),title='Shopping',metadata={'deadlineDate':iso(0)}))
req('/refresh',{})
wait('document.querySelector(".space-trigger")')
drag_queue('[aria-label="Paper"] .node-control','[data-view="all"]')
assert stored()[0]['title']=='Paper' and js('return !!document.querySelector(".space-trigger")')
for view in ('all','deadlines'):
 if view=='all': click('[data-view=all]')
 else: click('.space-views option[value=deadlines]')
 if view=='deadlines':
  assert js(r'return [...document.querySelectorAll(".node[aria-level=\"1\"]")].map(n=>n.ariaLabel)')==['Shopping','Draft','Paper']
  click('[aria-label="Paper"] .node-control')
 assert not js('return document.querySelector("[data-space-id], .add-task")')
 drag_queue('[aria-label="Paper"] .node-control','[aria-label="Shopping"]')
 assert len(stored())==1
 drag_queue('[aria-label="Slides"] .node-control','[aria-label="Shopping"]')
 assert js('return JSON.parse(localStorage.getItem("branchfold.tree.v1:other")).nodes[0].children[0].title')=='Slides'
 assert len(stored()[0]['children'])==1
 button('Undo')
 assert len(stored()[0]['children'])==2
assert js('return document.querySelectorAll(".node[aria-label=Draft]").length')==2
pointer_actions([{'type':'pointerMove','origin':js('return document.querySelector("[aria-label=Paper] .node-control")'),'x':0,'y':0},
 {'type':'pointerDown','button':0},{'type':'pause','duration':600}])
assert js('return document.querySelectorAll(".node.done").length')==4
assert not stored()[0]['done']
pointer_actions([{'type':'pointerUp','button':0}])
wait('document.querySelectorAll(".node").length===1')
assert stored()[0]['done']
button('Undo')
assert js('return document.querySelectorAll(".node[aria-label=Draft]").length')==2
click('[aria-label="Draft"][aria-level="1"] .node-control')
assert not js('return document.querySelector(".node[aria-label=Draft]")')
assert stored()[0]['children'][0]['done']
(ARTIFACTS/'workspace-views.png').write_bytes(base64.b64decode(req('/screenshot')))
button('Switch to Research')
assert len(stored())==1 and js('return document.querySelectorAll(".node[aria-label=Draft]").length')==1
print('PASS: computed views, fixed roots, cross-workspace moves, undo and nested deadline rows')

# Matrix placements project subtrees onto the current workspace view.
js('localStorage.clear()')
req('/window/rect', {'width':1260, 'height':850})
load([dict(task('Research proposal',dict(plan('Draft abstract',-1,0),tool='VSCode'),task('Review budget')),metadata={'queueTag':'Grant'}),
      task('Workshop',task('Book a room')),dict(task('Finished'),done=True)])
js('localStorage.setItem("branchfold.workspaces.v1",JSON.stringify({active:"main",spaces:[{id:"main",name:"Research"},{id:"other",name:"Home"}]}))')
js('localStorage.setItem("branchfold.tree.v1:other",JSON.stringify({version:1,nodes:[arguments[0]]}))',
   dict(task('Workshop'),title='Buy groceries',metadata={'matrix':'aside'}))
req('/refresh',{})
wait('document.querySelector(".matrix-trigger")')
click('.matrix-trigger')
def handle(pane, title):
 return pane+' .node[aria-label="'+title+'"] .node-control'
source='.matrix-source'
do='[data-quadrant=do]'
schedule='[data-quadrant=schedule]'
def names(pane):
 return js('return [...document.querySelectorAll(arguments[0]+" .node")].map(n=>n.ariaLabel)',pane)
drag_queue(handle(source,'Draft abstract'),schedule)
assert names(schedule)==['Draft abstract']
assert stored()[0]['children'][0]['metadata']['deadlineDate']==iso(-1)
drag_queue(handle(schedule,'Draft abstract'),do)
assert names(do)==['Draft abstract']
button('Undo')
assert names(schedule)==['Draft abstract']
button('Redo')
drag_queue(handle(source,'Research proposal'),schedule)
assert names(schedule)==['Research proposal','Draft abstract','Review budget'] and not names(do)
drag_queue(handle(schedule,'Draft abstract'),do)
assert not names(do)
drag_queue(handle(source,'Workshop'),'[data-quadrant=delegate]')
assert not names('[data-quadrant=aside]')
click('[data-view=all]')
assert names('[data-quadrant=aside]')==['Buy groceries']
(ARTIFACTS/'matrix.png').write_bytes(base64.b64decode(req('/screenshot')))
assert not js('return document.querySelector(".matrix-grid input, .matrix-grid .priority-badge")')
assert js('return document.querySelector("[data-quadrant=schedule] .task-deadline") && document.querySelector("[data-quadrant=schedule]").textContent.includes("VSCode")')
before=stored()
click(handle(schedule,'Research proposal'))
assert names(schedule)==['Research proposal'] and stored()==before
click(handle(schedule,'Research proposal'))
assert len(names(schedule))==3 and stored()==before
click(schedule+' [aria-label="Draft abstract"] .matrix-link')
assert js('return document.activeElement.ariaLabel')=='Draft abstract'
click(handle(schedule,'Review budget'))
assert stored()[0]['children'][1]['done']
click(handle(schedule,'Review budget'))
assert not stored()[0]['children'][1]['done']
drag_queue(handle('[data-quadrant=delegate]','Workshop'),schedule)
assert names(schedule)[-2:] == ['Workshop','Book a room']
drag_queue(handle(schedule,'Workshop'),schedule+' [aria-label="Research proposal"]')
assert names(schedule)[0]=='Workshop' and stored()[0]['id']=='Research proposal'
button('Undo')
button('Undo')
button('Expand Schedule')
assert not names(source) and not js('return document.querySelector(".matrix")')
assert js('return document.querySelector(".space-views select").value')=='schedule'
drag_queue(handle('.workspace','Review budget'),'.workspace [aria-label="Draft abstract"]',-13)
assert names('.workspace')==['Research proposal','Review budget','Draft abstract']
click('.space-views option[value=deadlines]')
click('.matrix-trigger')
assert names(schedule)==['Draft abstract'] and not names('[data-quadrant=aside]')
assert js('return document.querySelector(".matrix-source .tool-badges").textContent.includes("#Grant")')
click('[data-tab=main]')
drag_queue(handle(schedule,'Research proposal'),source)
assert not names(schedule) and stored()[0]['metadata']=={'queueTag':'Grant'}
assert 'important' not in stored()[0]['children'][1]['metadata']
req('/refresh',{})
wait('document.querySelector(".matrix-trigger")')
click('.matrix-trigger')
assert names('[data-quadrant=delegate]')==['Workshop','Book a room']
req('/window/rect',{'width':360,'height':800})
assert js('return document.documentElement.scrollWidth<=innerWidth')
print('PASS: Matrix drag, inheritance, filtering, full-page editing, undo, clearing, reload and narrow layout')
