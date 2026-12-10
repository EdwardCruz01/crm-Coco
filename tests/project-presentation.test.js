import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM} from 'jsdom';
import {isPanoramaRatio,assertProjectMediaLimits,MAX_PROJECT_PHOTOS,MAX_PROJECT_PANORAMAS} from '../js/project-media.js';
import {crm,useCrm,connectCrm,flushCrm} from '../js/store.js';

globalThis.window={dispatchEvent(){}};
const seed=structuredClone(useCrm());

test('el enlace de cada proyecto es único y se puede desactivar o renovar',async()=>{
  connectCrm(structuredClone(seed),'Admin','admin',async()=>{});
  const first=useCrm().projects[0];
  crm.saveProject({...first,description:'Presentación de prueba'});await flushCrm();
  const generated=useCrm().projects.find(p=>p.id===first.id);
  assert.match(generated.shareToken,/^[a-f0-9-]{36}$/);
  assert.equal(generated.shareEnabled,true);
  crm.setProjectSharing(first.id,'disable');await flushCrm();
  assert.equal(useCrm().projects.find(p=>p.id===first.id).shareEnabled,false);
  crm.setProjectSharing(first.id,'renew');await flushCrm();
  const renewed=useCrm().projects.find(p=>p.id===first.id);
  assert.equal(renewed.shareEnabled,true);
  assert.notEqual(renewed.shareToken,generated.shareToken);
});

test('solo se aceptan panoramas 2:1 y los límites pedidos',()=>{
  assert.equal(isPanoramaRatio(4000,2000),true);
  assert.equal(isPanoramaRatio(4000,3000),false);
  assert.equal(MAX_PROJECT_PHOTOS,4);
  assert.equal(MAX_PROJECT_PANORAMAS,2);
  assert.doesNotThrow(()=>assertProjectMediaLimits(4,2));
  assert.throws(()=>assertProjectMediaLimits(5,2),/4 fotos/);
  assert.throws(()=>assertProjectMediaLimits(4,3),/2 imágenes/);
});

test('la página compartida muestra solo la presentación sin entrada al CRM',async()=>{
  const token='12345678-1234-4234-8234-123456789abc';
  const dom=new JSDOM(readFileSync('proyecto.html','utf8'),{url:`https://crm.example/proyecto.html?t=${token}`});
  for(const key of ['window','document','location','localStorage'])globalThis[key]=dom.window[key];
  dom.window.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
  let sent;
  globalThis.fetch=async(_url,options)=>{
    sent=JSON.parse(options.body);
    return {ok:true,json:async()=>({name:'Residencial Naranja',description:'Lotes con vista panorámica',type:'Lote',location:'Huánuco',area:120,cover:'https://storage.example/cover',photos:['https://storage.example/one'],panoramas:['https://storage.example/360']})};
  };
  await import('../js/public-project.js');
  assert.equal(sent.token,token);
  assert.match(document.querySelector('h1').textContent,/Residencial Naranja/);
  assert.match(document.querySelector('.description').textContent,/Lotes con vista/);
  assert.equal(document.querySelectorAll('.photo-button').length,2);
  assert.equal(document.querySelectorAll('.panorama-choice').length,1);
  assert.match(document.querySelector('.panorama-placeholder').textContent,/Selecciona/);
  assert.ok(document.querySelector('.presentation-brand img'));
  assert.equal(document.querySelector('form'),null);
  assert.equal(document.querySelector('a[href*="clientes"]'),null);
});
