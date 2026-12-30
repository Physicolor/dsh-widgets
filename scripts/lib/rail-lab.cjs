'use strict'

// DSH 0.3 uses a checksummed Zstd header frame followed by event frames.
// Seed only synthetic, completed turns. Never clone a user's profile or
// sign into an existing host. The generated home belongs to one invocation.
const fs = require('node:fs')
const path = require('node:path')
const { randomUUID } = require('node:crypto')
const { spawn, spawnSync } = require('node:child_process')
const zlib = require('node:zlib')
const { ROOT } = require('./probe-harness.cjs')

// Only the launcher can associate a running, disposable service with its
// origin. A look-alike page or an arbitrary localhost URL is insufficient.
const activeLabs = new WeakMap()
const isLabPage = (lab, url) => activeLabs.get(lab) === new URL(url).origin

function seedChat(home, cwd, count) {
  const id = 'session-' + randomUUID()
  const createdAt = Date.now() - count * 6500
  const header = { type: 'session', version: 4, id, createdAt, cwd, isSeeded: false, delegationDepth: 0, agentPreset: 'standard' }
  const events = []
  const add = (type, data, append = false) => events.push({
    type, seq: events.length, time: createdAt + events.length * 1000, data,
    ...(append ? { surfaceOp: 'append' } : {}),
  })
  const message = (role, source, text) => ({ role, id: randomUUID(), content: [{ type: 'text', text }], source })
  for (let turn = 1; turn <= count; turn++) {
    const source = { kind: 'user' }
    add('turn/start', { turn, trigger: { kind: 'message', source } })
    add('user/message', message('user', source, `组件栏测试 · 第 ${turn} 轮，请核对这次会话的显示效果。`), true)
    add('step/start', { turn, step: 1 })
    add('assistant/message', {
      turn, step: 1, stream: [],
      message: message('assistant', { kind: 'model', provider: 'fixture', model: 'local' },
        `**隔离测试 ${turn}**\n\n以下内容是本地生成的排版样例。\n\n- 正文和输入框保持居中\n- 右侧显示会话摘要和组件\n\n| 观测项 | 状态 |\n| --- | --- |\n| 组件栏 | 检查中 |\n| 会话摘要 | 检查中 |`),
      usage: { inputTokens: 1200, cacheReadTokens: 10000, outputTokens: 256, cacheWriteTokens: 0 },
    }, true)
    add('step/end', { turn, step: 1 })
    add('turn/end', { turn, reason: { kind: 'completed' } })
  }
  const key = cwd.replace(/[\\/:]+/g, '-').replace(/[^a-zA-Z0-9._-]/g, c =>
    '~' + c.charCodeAt(0).toString(16).toUpperCase().padStart(4,'0')).replace(/^-+/, '').slice(0, 251)
  const dir = path.join(home, 'sessions', '--' + key + '--', id)
  fs.mkdirSync(dir, { recursive: true })
  const pack = rows => zlib.zstdCompressSync(Buffer.from(rows.map(r => JSON.stringify(r)).join('\n') + '\n'), {
    params: { [zlib.constants.ZSTD_c_checksumFlag]: 1 },
  })
  fs.writeFileSync(path.join(dir, 'session.v4.jsonl.zstd'), Buffer.concat([pack([header]), pack(events)]))
  return id
}

// Only the disposable profile loads this client. Give the native panel
// synthetic activity records through the host service. This exercises its own
// list, fold button, scroll box and timestamps without running any jobs.
function activityFixture(ctx, registry) {
  ctx.effect(() => {
    window.__railRegistry = registry
    const listeners = new Set()
    let items = []
    const titles = ['核对组件尺寸', '读取示例用量', '检查图表标签', '整理缓存记录', '汇总测试结果', '生成本地预览']
    window.__railTasks = count => {
      items = Array.from({length:count}, (_,i)=>({
        id:'sample-'+i, status:'done', time:Date.now()-(i+1)*60000,
        text:titles[i % titles.length]+' · '+(i+1),
        details:{ title:titles[i % titles.length], description:['隔离测试数据，没有启动后台任务。'] },
      }))
      for (const update of listeners) update()
    }
    const unregister = ctx.get('sessionPanelActivities').register({
      id:'widgets-lab', title:()=> '后台任务 · 示例', showOnIsland:false,
      observe:()=>({
        getSnapshot:()=>items,
        subscribe(fn){ listeners.add(fn); return ()=>listeners.delete(fn) },
      }),
    })
    return () => { delete window.__railTasks; delete window.__railRegistry; unregister() }
  })
}

function stageActivities(web) {
  const name = 'dsh-widgets-lab-activities'
  const dir = path.join(web, 'node_modules', name)
  fs.mkdirSync(dir, {recursive:true})
  fs.writeFileSync(path.join(dir,'package.json'), JSON.stringify({
    name, version:'0.0.0', private:true, type:'module',
    exports:{'.':'./host.js','./client':'./client.js','./package.json':'./package.json','./cordis.patch.yml':'./cordis.patch.yml'},
    dsh:{bundle:{patch:'./cordis.patch.yml'},client:{platform:'web',external:['dsh-widgets/client']}},
  }))
  fs.writeFileSync(path.join(dir,'host.js'), 'export function apply() {}\n')
  fs.writeFileSync(path.join(dir,'cordis.patch.yml'), '- insert:\n    - id: widgets-lab-activities\n      name: '+name+'\n')
  fs.writeFileSync(path.join(dir,'client.js'), `window.__ModuleLoader__.load({
    id: "${name}", factory: require => ({
      inject: ["sessionPanelActivities"],
      apply: ctx => {
        (${activityFixture.toString()})(ctx, require("dsh-widgets/client"));
        if (${JSON.stringify(process.env.DSH_WIDGETS_SCHEDULE_FIXTURE === '1')}) {
          ctx.inject(['remote','remote.schedule'], inner => {
            let owned;
            const face=inner.get('remote').schedule;
            window.__widgetsLabSchedule=async op=>{
              if(op==='create' && !owned){
                const result=await face.create({title:'Widgets LAB A',prompt:'Disposable local fixture; never run',timing:{kind:'after',after_seconds:86400}});
                if(result?.ok)owned=result.value?.id;
                return result;
              }
              if(!owned)throw Error('No owned fixture schedule');
              if(op==='rename')return face.edit({id:owned,action:'update',patch:{title:'Widgets LAB B'}});
              if(op==='delete'){const r=await face.edit({id:owned,action:'delete'});if(r?.ok)owned=undefined;return r;}
              throw Error('Unexpected fixture operation');
            };
            return ()=>{delete window.__widgetsLabSchedule};
          });
        }
      }
    })
  });\n`)
  return name
}

function seedWorkspace(home, cwd, turns) {
  fs.mkdirSync(cwd, { recursive: true })
  const sessionIds = turns.map(count => seedChat(home, cwd, count))
  const uuid = randomUUID()
  const now = new Date().toISOString()
  fs.mkdirSync(path.join(home, 'storages'))
  fs.writeFileSync(path.join(home, 'storages/workspace.json'), JSON.stringify({
    unit: { name: 'workspace', version: 2 },
    global: { initialized: true, workspaceIds: [uuid], archivedSessionIds: [], pinnedSessionIds: [], defaultWorkspaceId: uuid },
    tables: { workspaces: { [uuid]: { path: cwd, title: 'Widgets Lab', sessionIds, createdAt: now, updatedAt: now } } },
  }))
  return sessionIds
}

function stageSources(web, pluginDir, withExample) {
  const bundles = ['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app']
  const dependencies = {}
  const stage = (src, files) => {
    const { name, version } = JSON.parse(fs.readFileSync(path.join(src, 'package.json')))
    if (!['dsh-widgets', 'dsh-widgets-example'].includes(name)) throw Error('Unexpected lab package')
    const dir = path.join(web, 'node_modules', name)
    fs.mkdirSync(path.join(dir, 'lib'), { recursive: true })
    for (const file of ['package.json', 'cordis.patch.yml', 'lib/client.js', ...files]) {
      fs.cpSync(path.join(src, file), path.join(dir, file), { recursive: true })
    }
    dependencies[name] = version
    bundles.push(name)
  }
  fs.mkdirSync(web, { recursive: true })
  if (pluginDir) stage(pluginDir, ['lib/index.js', 'locale', 'icon.svg'])
  if (withExample) stage(path.join(ROOT, 'examples/steps-per-turn'), ['host.js'])
  fs.writeFileSync(path.join(web, 'package.json'), JSON.stringify({
    name: 'dsh-profile-web', private: true, dependencies, dsh: { profile: { bundles } },
  }))
  for (const file of ['cordis.yml', 'cordis.patch.yml']) fs.writeFileSync(path.join(web, file), '[]\n')
}

async function launchLab({ pluginDir = ROOT, withExample = true, archives = [], turns = [3,240], withStream = false, hostOnly = false, withActivities = true } = {}) {
  if (hostOnly && archives.length) throw Error('Host-only runs cannot install archives')
  const exe = process.env.DSH_WIDGETS_DESKTOP
  const cli = process.env.DSH_WIDGETS_CLI
  if (!exe && !cli) throw Error('Set DSH_WIDGETS_DESKTOP to the installed desktop executable or DSH_WIDGETS_CLI to a native dsh executable')
  const home = fs.mkdtempSync(path.join(ROOT, '.tmp-rail-lab-'))
  let host, stream, lab
  const stop = async () => {
    if (lab) activeLabs.delete(lab)
    if (stream) await stream.close()
    if (host?.pid && host.exitCode === null && host.signalCode === null) {
      await new Promise(resolve => { host.once('exit', resolve); host.kill() })
    }
    if (path.dirname(home) !== ROOT || !path.basename(home).startsWith('.tmp-rail-lab-')) throw Error('Invalid lab path')
    // On Windows a short-lived session worker can still hold the demo
    // directory just after the web host exits.
    fs.rmSync(home, { recursive: true, force: true, maxRetries: 8, retryDelay: 260 })
  }
  try {
    const cwd = path.join(home, 'demo')
    const ids = seedWorkspace(home, cwd, turns)
    const env = { DSH_HOME: home, DSH_PROFILE: 'web', DSH_NO_TELEMETRY: '1', NO_COLOR: '1' }
    for (const name of ['PATH', 'HOME', 'TEMP', 'TMP', 'SystemRoot', 'WINDIR', 'USERPROFILE', 'LOCALAPPDATA', 'APPDATA', 'ComSpec', 'PATHEXT', 'LANG']) {
      if (process.env[name]) env[name] = process.env[name]
    }
    const prefix = []
    const cliScript = process.env.DSH_WIDGETS_CLI_JS
    if (cliScript && !exe) {
      if (!path.isAbsolute(cliScript) || !fs.statSync(cliScript).isFile()) throw Error("DSH_WIDGETS_CLI_JS must be an existing absolute launcher path")
      prefix.push(cliScript)
    }
    if (exe) {
      env.ELECTRON_RUN_AS_NODE = '1'
      prefix.push('--expose-internals', path.join(path.dirname(exe), 'resources/app.asar/dsh/node_modules/@deepseek-ai/dsh-desktop-host/lib/cli.js'))
    }
    const web = path.join(home, 'profiles/web')
    if (archives.length) {
      if (archives.length !== (withExample ? 2 : 1)) throw Error('Unexpected number of isolated archives')
      for (const archive of archives) {
        if (!archive.endsWith('.tgz') || !fs.statSync(archive).isFile()) throw Error('Expected a local .tgz')
        const result = spawnSync(exe || cli, [...prefix,'plugin','--profile','web','add',path.resolve(archive),'--ignore-scripts'],
          { cwd, env, windowsHide:true, encoding:'utf8', timeout:90000 })
        if (result.status !== 0) throw Error('Lab install failed: '+path.basename(archive)+' '+(result.stderr || result.error || '').toString().slice(-500))
      }
    } else {
      stageSources(web, hostOnly ? null : pluginDir, !hostOnly && withExample)
    }
    if (withStream) {
      const { startStream, streamConfig } = require('./rail-stream.cjs')
      stream = await startStream()
      env.WIDGETS_LOCAL_DUMMY = 'offline-fixture'
      fs.writeFileSync(path.join(web,'cordis.patch.yml'), JSON.stringify(streamConfig(stream.port)))
    }
    if (!hostOnly && withActivities) {
      const manifest = path.join(web,'package.json')
      const profile = JSON.parse(fs.readFileSync(manifest,'utf8'))
      const fixture = stageActivities(web)
      profile.dependencies[fixture] = '0.0.0'
      profile.dsh.profile.bundles.push(fixture)
      fs.writeFileSync(manifest, JSON.stringify(profile))
    }
    const startHost = async (runnerPrefix, port) => {
      const args = [...runnerPrefix,'web','--no-open','--host','127.0.0.1','--port',String(port)]
      host = spawn(exe || cli, args, { cwd, env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] })
      return new Promise((resolve, reject) => {
      let log = ''
      const timer = setTimeout(() => reject(Error('Isolated DSH did not start within 40s')), 40000)
      const read = chunk => {
        log = (log + chunk.toString()).slice(-4096)
        const found = log.match(/http:\/\/127\.0\.0\.1:\d+\/\?token=[^\s]+(?=\s)/)
        if (found) { clearTimeout(timer); resolve(found[0]) }
      }
      host.stdout.on('data', read)
      host.stderr.on('data', read)
      host.once('error', error => { clearTimeout(timer); reject(error) })
      host.once('exit', code => { clearTimeout(timer); reject(Error('Isolated DSH exited: ' + code)) })
    })
    }
    const url = await startHost(prefix, 0)
    const upgrade = async (nextCliScript, archive) => {
      if (exe || stream || hostOnly || withActivities || !cli) throw Error('Upgrade only in dedicated disposable CLI lab')
      if (!path.isAbsolute(nextCliScript) || !fs.statSync(nextCliScript).isFile() || !archive.endsWith('.tgz') || !fs.statSync(archive).isFile()) throw Error('Invalid local upgrade inputs')
      if (path.dirname(home) !== ROOT || !path.basename(home).startsWith('.tmp-rail-lab-')) throw Error('Invalid isolated profile')
      const port = Number(new URL(lab.url).port)
      if (host?.pid && host.exitCode === null && host.signalCode === null) await new Promise(resolve=>{host.once('exit',resolve);host.kill()})
      const nextPrefix=[nextCliScript]
      const result=spawnSync(cli,[...nextPrefix,'plugin','--profile','web','add',path.resolve(archive),'--ignore-scripts'],{cwd,env,windowsHide:true,encoding:'utf8',timeout:90000})
      if(result.status !== 0) throw Error('Isolated profile upgrade failed: '+(result.stderr||result.error||result.stdout||'').toString().slice(-900))
      const installed=JSON.parse(fs.readFileSync(path.join(web,'node_modules','dsh-widgets','package.json'),'utf8')).version
      lab.url=await startHost(nextPrefix,port)
      activeLabs.set(lab,new URL(lab.url).origin)
      return installed
    }
    lab = { url, ids, stop, stream, hostOnly, upgrade }
    activeLabs.set(lab, new URL(url).origin)
    return lab
  } catch (error) {
    await stop()
    throw error
  }
}

module.exports = { launchLab, isLabPage }
