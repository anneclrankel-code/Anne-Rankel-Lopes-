# Teste do AllSet com banco de dados: abre o app num navegador com um Supabase de mentira
# (tests/allset-fake-supabase.js) e confere login, gravação, sincronização e a demonstração.
# Como rodar: python3 tests/allset_nuvem_test.py   (precisa do Playwright)
import asyncio, json, os, subprocess, time
from playwright.async_api import async_playwright
AQUI=os.path.dirname(os.path.abspath(__file__)); REPO=os.path.dirname(AQUI)
srv=subprocess.Popen(['python3','-m','http.server','8765','-d',REPO],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
FAKE=open(os.path.join(AQUI,'allset-fake-supabase.js')).read()
falhas=[]
def ok(c,msg):
    print(('✅ ' if c else '❌ ')+msg)
    if not c: falhas.append(msg)
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch()
    ctx=await b.new_context(viewport={'width':390,'height':844})
    async def rota(route): await route.fulfill(status=200, content_type='application/javascript', body=FAKE)
    await ctx.route('https://cdn.jsdelivr.net/npm/@supabase/**', rota)
    pg=await ctx.new_page(); erros=[]
    pg.on('pageerror', lambda e: erros.append(str(e)))
    await pg.goto('http://localhost:8765/allset/'); await pg.wait_for_selector('#fLogin')
    t=await pg.inner_text('#app')
    ok('Continuar com Google' not in t, 'login real: sem o botão de Google de mentira')
    ok('Só quero testar' in t, 'login real: opção de testar sem conta')
    cr=await pg.evaluate('window.__fakeCreated')
    ok(cr['url']=='https://tmqwkcrvmtmbyckuaonb.supabase.co' and cr['opts']['db']['schema']=='allset', 'usa a URL do projeto e o schema allset')
    await pg.screenshot(path='/tmp/allset-login.png')
    # senha errada (sem conta)
    await pg.fill('#fLogin input[name=email]','anne@exemplo.com'); await pg.fill('#fLogin input[name=senha]','123456'); await pg.click('#fLogin button[type=submit]')
    await pg.wait_for_selector('.erro'); ok('incorretos' in await pg.inner_text('.erro'), 'senha errada mostra "E-mail ou senha incorretos"')
    # criar conta
    await pg.click('[data-act=authTela][data-t=cadastro]')
    await pg.fill('#fCad input[name=nome]','Anne Rankel'); await pg.fill('#fCad input[name=email]','anne@exemplo.com'); await pg.fill('#fCad input[name=senha]','segredo1')
    await pg.check('#fCad input[name=termos]'); await pg.click('#fCad button[type=submit]')
    await pg.wait_for_function("!document.querySelector('#fCad') && !document.querySelector('.loading')", timeout=8000)
    ok(await pg.evaluate('state.mode')=='db', 'depois de criar a conta, o app usa o banco')
    d=json.loads(await pg.evaluate("localStorage.getItem('fake-db')"))
    ok(len(d['casas'])==1, 'criou a casa da família na primeira entrada')
    ok(await pg.evaluate("localStorage.getItem('allset-compras')") is None, 'não carrega os exemplos da demonstração')
    # gravar em vários módulos
    await pg.evaluate("""gravar('compras',{id:'c1',nome:'Leite',qtd:2,secao:'Frios e laticínios'});
      gravar('tarefas',{id:'t1',titulo:'Pagar luz',ordem:1}); casa.push({id:'pa',nome:'Anne',perfil:'mulher'}); salvarCasa();""")
    await pg.wait_for_timeout(1500)
    d=json.loads(await pg.evaluate("localStorage.getItem('fake-db')"))
    cols=sorted((r['colecao'],r['doc_id']) for r in d['documentos'])
    ok(('compras','c1') in cols and ('tarefas','t1') in cols and ('casa','pessoas') in cols, 'compras, tarefas e casa gravados no banco: '+str(cols))
    # criar uma viagem pela tela
    await pg.evaluate("state.view='nova'; state.form=novoForm(); state.form.nome='Praia'; state.form.tipos=['praia']; state.form.quem={mulher:1}; criarViagem();")
    await pg.wait_for_timeout(1200)
    d=json.loads(await pg.evaluate("localStorage.getItem('fake-db')"))
    v=[r for r in d['documentos'] if r['colecao']=='viagens']
    ok(len(v)==1 and len(v[0]['dados']['itens'])>5, 'viagem gravada com %d itens'%(len(v[0]['dados']['itens']) if v else 0))
    # recarregar: continua logada e com os dados
    await pg.reload(); await pg.wait_for_function("typeof state!=='undefined' && state.mode==='db' && !state.loading", timeout=8000)
    r=await pg.evaluate("[Object.keys(COL.compras.docs), Object.keys(trips).length, casa.length, sessao&&sessao.nome]")
    ok(r[0]==['c1'] and r[1]==1 and r[2]==1 and r[3]=='Anne Rankel', 'depois de recarregar: continua logada e com tudo: '+str(r))
    # outro aparelho da família grava direto no banco -> aparece sozinho
    await pg.evaluate("""(()=>{const d=JSON.parse(localStorage.getItem('fake-db'));
      d.documentos.push({casa_id:d.casas[0].id,colecao:'compras',doc_id:'c2',dados:{nome:'Café',qtd:1,secao:'Mercearia'},atualizado_em:new Date().toISOString()});
      d.documentos=d.documentos.filter(r=>r.doc_id!=='t1'); localStorage.setItem('fake-db',JSON.stringify(d));})()""")
    await pg.wait_for_function("COL.compras.docs.c2 && !COL.tarefas.docs.t1", timeout=26000)
    ok(True, 'mudanças de outro aparelho (inclusão e exclusão) aparecem sozinhas em até 20 s')
    # apagar
    await pg.evaluate("remover('compras','c1')"); await pg.wait_for_timeout(800)
    d=json.loads(await pg.evaluate("localStorage.getItem('fake-db')"))
    ok(not any(r['doc_id']=='c1' for r in d['documentos']), 'remover apaga no banco')
    # abrir os módulos sem erro
    for m in ['compras','tarefas','manutencao','agenda','convidados','festaCompras','viagens']:
        await pg.evaluate(f"abrirModulo('{m}')"); await pg.wait_for_timeout(150)
    ok(not erros, 'todos os módulos abrem sem erro '+str(erros[:3]))
    await pg.evaluate("state.view='inicio'; render()"); await pg.screenshot(path='/tmp/allset-inicio.png')
    # convite: Anne abre a Casa e convida
    await pg.evaluate("abrirModulo('casa')")
    await pg.wait_for_selector('[data-act=convidar]', timeout=5000)
    t=await pg.inner_text('#app'); ok('família no app' in t.lower() and '(você)' in t, 'tela Casa mostra a família, com você como quem criou a casa')
    await pg.click('[data-act=convidar]'); await pg.wait_for_selector('.modal')
    titulo=await pg.inner_text('.modal h2'); cod1=titulo.split(':')[-1].strip()
    ok(len(cod1)==7 and cod1[3]=='-', 'gera código de convite no formato ABC-123: '+cod1)
    await pg.screenshot(path='/tmp/allset-convite.png')
    await pg.click('.modal [data-act=cancel]')
    cod2=await pg.evaluate("NUVEM.criarConvite(db.casaId)")
    await pg.screenshot(path='/tmp/allset-casa.png', full_page=True)
    # sair
    await pg.evaluate("state.view='inicio'; render(); document.querySelector('[data-act=conta]').click()"); await pg.click('[data-act=okconfirm]')
    await pg.wait_for_selector('#fLogin', timeout=8000); ok(True, 'sair volta para o login')
    # outra pessoa sem convite não vê os dados
    await pg.click('[data-act=authTela][data-t=cadastro]')
    await pg.fill('#fCad input[name=nome]','Visita'); await pg.fill('#fCad input[name=email]','outra@exemplo.com'); await pg.fill('#fCad input[name=senha]','segredo2')
    await pg.check('#fCad input[name=termos]'); await pg.click('#fCad button[type=submit]')
    await pg.wait_for_function("typeof state!=='undefined' && state.mode==='db' && !state.loading && sessao", timeout=8000)
    r=await pg.evaluate("[Object.keys(COL.compras.docs).length, Object.keys(trips).length]")
    ok(r==[0,0], 'outra conta começa vazia e não vê os dados da Anne')
    # ela entra com o código pela tela Casa
    await pg.evaluate("abrirModulo('casa')"); await pg.wait_for_selector('[data-act=usarConvite]', timeout=5000)
    ok(await pg.query_selector('[data-act=convidar]') is not None, 'na casa própria, ela também pode convidar')
    await pg.click('[data-act=usarConvite]'); await pg.fill('#modalInput', cod1.lower()); await pg.click('[data-act=okconfirm]')
    await pg.wait_for_function("typeof state!=='undefined' && state.mode==='db' && !state.loading && COL.compras.docs.c2", timeout=10000)
    ok(True, 'com o código, ela passa a ver as listas da Anne')
    await pg.evaluate("abrirModulo('casa')"); await pg.wait_for_selector('.pessoa-it', timeout=5000); await pg.wait_for_timeout(500)
    t=await pg.inner_text('#app')
    ok('Anne Rankel' in t and 'Visita (você)' in t and await pg.query_selector('[data-act=convidar]') is None, 'na casa da Anne ela aparece como membro e não pode convidar')
    d=json.loads(await pg.evaluate("localStorage.getItem('fake-db')"))
    ok(len(d['casas'])==1, 'a casa vazia que ela tinha criado foi apagada')
    # código usado não serve de novo
    await pg.click('[data-act=usarConvite]'); await pg.fill('#modalInput', cod1); await pg.click('[data-act=okconfirm]')
    await pg.wait_for_timeout(600); ok('inválido' in await pg.inner_text('body'), 'código já usado é recusado')
    # Marcus cria conta já com o código
    await pg.evaluate("localStorage.removeItem('fake-session')"); await pg.reload(); await pg.wait_for_selector('#fLogin')
    await pg.click('[data-act=authTela][data-t=cadastro]')
    await pg.fill('#fCad input[name=nome]','Marcus'); await pg.fill('#fCad input[name=email]','marcus@exemplo.com'); await pg.fill('#fCad input[name=senha]','segredo3')
    await pg.fill('#fCad input[name=convite]', cod2); await pg.check('#fCad input[name=termos]'); await pg.click('#fCad button[type=submit]')
    await pg.wait_for_function("typeof state!=='undefined' && state.mode==='db' && !state.loading && COL.compras.docs.c2", timeout=10000)
    ok(True, 'criando a conta com o código, o Marcus já cai na casa da Anne')
    d=json.loads(await pg.evaluate("localStorage.getItem('fake-db')"))
    ok(len(d['casas'])==1 and len(d['membros'])==3, 'uma casa só, com 3 pessoas')
    # Anne remove a Visita
    await pg.evaluate("localStorage.removeItem('fake-session')"); await pg.reload(); await pg.wait_for_selector('#fLogin')
    await pg.fill('#fLogin input[name=email]','anne@exemplo.com'); await pg.fill('#fLogin input[name=senha]','segredo1'); await pg.click('#fLogin button[type=submit]')
    await pg.wait_for_function("typeof state!=='undefined' && state.mode==='db' && !state.loading && sessao", timeout=8000)
    await pg.evaluate("abrirModulo('casa')"); await pg.wait_for_selector('[data-act=removerMembro]', timeout=5000)
    n=len(await pg.query_selector_all('[data-act=removerMembro]')); ok(n==2, 'a Anne pode remover os 2 membros (e não a si mesma)')
    vid=await pg.evaluate("state.familia.lista.find(m=>m.email==='outra@exemplo.com').user_id")
    await pg.click(f'[data-act=removerMembro][data-id="{vid}"]'); await pg.click('[data-act=okconfirm]'); await pg.wait_for_timeout(800)
    t=await pg.inner_text('#app'); ok('outra@exemplo.com' not in t and 'marcus@exemplo.com' in t, 'remover tira a pessoa da família')
    await pg.screenshot(path='/tmp/allset-casa-final.png', full_page=True)
    await pg.evaluate("localStorage.removeItem('fake-session')"); await pg.reload(); await pg.wait_for_selector('#fLogin')
    # demo
    await pg.click('[data-act=testarDemo]'); await pg.wait_for_selector('[data-act=google]')
    ok(await pg.evaluate("state.mode")=='demo', '"Só quero testar" abre a demonstração de antes')
    ok(not erros, 'sem erros na página '+str(erros[:3]))
    await b.close()
asyncio.run(main()); srv.terminate()
print('FALHAS:',len(falhas))
