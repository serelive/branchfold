"""Firefox child-creation shortcut regression. Start Vite :5174 and geckodriver :4444 first."""
import json
import time
import tempfile
from pathlib import Path
import urllib.request

BASE = 'http://127.0.0.1:4444'

def request(path, data=None, method=None):
    req = urllib.request.Request(BASE + path, data=json.dumps(data).encode() if data is not None else None,
                                 headers={'Content-Type': 'application/json'}, method=method)
    with urllib.request.urlopen(req, timeout=60) as response:
        return json.load(response)['value']

profile_root = Path(__file__).resolve().parents[1] / '.tools/browser-regression'
profile_root.mkdir(parents=True, exist_ok=True)
profile = tempfile.mkdtemp(prefix='children-', dir=profile_root)
session = request('/session', {'capabilities': {'alwaysMatch': {'browserName': 'firefox',
                  'moz:firefoxOptions': {'args': ['-headless', '-profile', profile]}}}})['sessionId']
BASE += '/session/' + session

def js(script):
    return request('/execute/sync', {'script': script, 'args': []})

def wait(script):
    for _ in range(100):
        if js('return ' + script):
            return
        time.sleep(.05)
    raise AssertionError(script)

ENTER, TAB, SHIFT, CTRL, ALT = '\ue007', '\ue004', '\ue008', '\ue009', '\ue00a'

def press(key, *modifiers):
    actions = [{'type':'keyDown','value':m} for m in modifiers]
    actions += [{'type':'keyDown','value':key}, {'type':'keyUp','value':key}]
    actions += [{'type':'keyUp','value':m} for m in reversed(modifiers)]
    request('/actions', {'actions':[{'type':'key','id':'keyboard','actions':actions}]})

def reset():
    js("localStorage.setItem('branchfold.tree.v1', JSON.stringify({version:1,nodes:[{id:'r',title:'Root',done:false,children:[{id:'a',title:'Existing',done:false,children:[]}]}]}))")
    request('/refresh', {})
    wait('document.querySelector("[data-row-id=a]")')

def check_line(level, titles):
    wait('document.querySelectorAll("[data-row-id]").length === 3')
    assert js("return [...document.querySelectorAll('input.title')].map(n=>n.value)") == titles
    assert js("return document.activeElement.matches('input.title') && !document.activeElement.readOnly && !document.activeElement.value")
    assert js("return document.activeElement.closest('[data-row-id]').getAttribute('aria-level')") == str(level)

try:
    request('/url', {'url': 'http://127.0.0.1:5174/'})
    wait('document.querySelector("main")')
    for last in [False, True]:
        reset()
        js("document.querySelector('[data-row-id=r]').focus()")
        press('c', *([ALT] if last else []))
        check_line(2, ['Root','Existing',''] if last else ['Root','','Existing'])

    reset()
    js("document.querySelector('[data-row-id=r] input').click()")
    press(ENTER, CTRL)
    press(ENTER, CTRL, ALT)
    assert js("return document.querySelectorAll('[data-row-id]').length === 2 && document.activeElement.dataset.nodeId === 'r'")
    press(ENTER)
    check_line(2, ['Root','','Existing'])

    reset()
    js("document.querySelector('[data-row-id=a] input').click()")
    press(ENTER)
    check_line(2, ['Root','Existing',''])
    press(TAB, SHIFT)
    check_line(1, ['Root','Existing',''])
    print('PASS: Enter inserts directly below, Shift+Tab outdents, Ctrl combinations are inactive and C/Alt+C retain child ordering')
finally:
    request('', method='DELETE')
