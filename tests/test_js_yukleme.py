"""Statik JS yükleme testi — tarayıcı olmadan `require` ile çalıştırıp
erken atama / tanımsız değişken hatalarını yakalar (v309'da bulunan regresyon).

Node yoksa atlanır (CI'da node bulunur, yerelde de var).
"""
from __future__ import annotations

import json
import shutil
import subprocess
import unittest
from pathlib import Path

KOK = Path(__file__).resolve().parent.parent
PUBLIC = KOK / "cf" / "public"

# Tarayıcı API'lerinin en küçük taklidi: script yüklenirken patlamamalı
STUB = """
const el = () => ({ hidden:false, innerHTML:'', style:{}, value:'', onclick:null,
  querySelectorAll:()=>[], querySelector:()=>null, addEventListener(){}, setAttribute(){}, getAttribute(){return null} });
global.window = { addEventListener(){}, matchMedia:()=>({matches:false,addListener(){}}) };
global.document = { addEventListener(){}, getElementById:el, querySelector:()=>null,
  querySelectorAll:()=>[], createElement:()=>({style:{},setAttribute(){},appendChild(){}}),
  body:{appendChild(){},classList:{add(){},remove(){}}}, hidden:false, title:'' };
global.localStorage = { getItem:()=>null, setItem(){}, removeItem(){} };
global.sessionStorage = { getItem:()=>null, setItem(){}, removeItem(){} };
global.navigator = { serviceWorker:{ register:()=>Promise.resolve(), ready:Promise.resolve({}) },
  userAgent:'test', language:'tr' };
global.fetch = () => Promise.resolve({ ok:true, json:()=>Promise.resolve({}) });
global.location = { reload(){}, replace(){}, href:'', search:'' };
global.setInterval = () => 0;
global.Notification = function(){};
Notification.permission = 'default';
Notification.requestPermission = () => Promise.resolve('granted');
global.Capacitor = undefined;
"""


@unittest.skipIf(shutil.which("node") is None, "node yok")
class JsYuklemeTesti(unittest.TestCase):
    def _yukle(self, dosya: str) -> subprocess.CompletedProcess:
        betik = STUB + f"\nrequire({json.dumps(str(PUBLIC / dosya))});\nconsole.log('OK');\n"
        return subprocess.run(["node", "-e", betik], capture_output=True, text=True, timeout=60)

    def test_kurye_js(self):
        r = self._yukle("kurye.js")
        self.assertIn("OK", r.stdout, f"kurye.js yüklenemedi:\n{r.stdout}\n{r.stderr}")

    def test_kurye_paket_js(self):
        # kurye-paket.js, window.KY'ye bağımlı → önce kurye.js yüklenir
        betik = (STUB + f"\nrequire({json.dumps(str(PUBLIC / 'kurye.js'))});\n"
                 f"require({json.dumps(str(PUBLIC / 'kurye-paket.js'))});\nconsole.log('OK');\n")
        r = subprocess.run(["node", "-e", betik], capture_output=True, text=True, timeout=60)
        self.assertIn("OK", r.stdout, f"kurye-paket.js yüklenemedi:\n{r.stderr}")

    def test_api_js(self):
        r = self._yukle("api.js")
        self.assertIn("OK", r.stdout, f"api.js yüklenemedi:\n{r.stderr}")


if __name__ == "__main__":
    unittest.main()
