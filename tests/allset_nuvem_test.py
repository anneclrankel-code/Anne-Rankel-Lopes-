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
    # sair
    await pg.evaluate("document.querySelector('[data-act=conta]').click()"); await pg.click('[data-act=okconfirm]')
    await pg.wait_for_selector('#fLogin', timeout=8000); ok(True, 'sair volta para o login')
    # outra pessoa não vê os dados
    await pg.click('[data-act=authTela][data-t=cadastro]')
    await pg.fill('#fCad input[name=nome]','Visita'); await pg.fill('#fCad input[name=email]','outra@exemplo.com'); await pg.fill('#fCad input[name=senha]','segredo2')
    await pg.check('#fCad input[name=termos]'); await pg.click('#fCad button[type=submit]')
    await pg.wait_for_function("typeof state!=='undefined' && state.mode==='db' && !state.loading && sessao", timeout=8000)
    r=await pg.evaluate("[Object.keys(COL.compras.docs).length, Object.keys(trips).length]")
    ok(r==[0,0], 'outra conta começa vazia e não vê os dados da Anne')
    # demo
    await pg.evaluate("localStorage.removeItem('fake-session')"); await pg.reload(); await pg.wait_for_selector('#fLogin')
    await pg.click('[data-act=testarDemo]'); await pg.wait_for_selector('[data-act=google]')
    ok(await pg.evaluate("state.mode")=='demo', '"Só quero testar" abre a demonstração de antes')
    ok(not erros, 'sem erros na página '+str(erros[:3]))
    await b.close()
asyncio.run(main()); srv.terminate()
print('FALHAS:',len(falhas))
