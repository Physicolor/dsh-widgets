'use strict'

// Local OpenAI-compatible stream for the disposable Harness profile. The
// fixture never stores request bodies, headers or account information.
const http = require('node:http')
const { once } = require('node:events')
const { scrubRail } = require('./rail-scrub.cjs')

function streamConfig(port) {
  if (!Number.isInteger(port) || port <= 1024 || port > 65535) throw Error('Invalid fixture port')
  const provider = {
    displayName: 'Widgets Test', apiKeyEnv: 'WIDGETS_LOCAL_DUMMY', api: 'openai-completions',
    baseURL: 'http://127.0.0.1:' + port + '/v1',
    models: [{id: 'local-stream', name: 'Local Stream', contextWindow: 1048576, maxTokens: 8192}],
  }
  return [
    {id: 'llm-pi-ai', config: {providers: {'local-fixture': provider}}},
    {id: 'agent-default-model', config: {provider: 'local-fixture', model: 'local-stream'}},
    {id: 'session-title-llm', disabled: true},
  ]
}

function chunks(pattern, groups) {
  const group = pattern === 'plain' ? ['这','是','本','地','测','试','。',' '] :
    ['**核对','记录**','，正在','更新。','\n\n','- 第一项','完成','\n- 第二项','已确认。','\n\n']
  return [...Array.from({length:groups}, () => group).flat(), '\n\n', '结果确认完毕', ' · WIDGETS-OK']
}

async function startStream() {
  const events = []
  let current = null
  let release = null
  let config = {pattern: 'markdown', pace: 43, startIn: 1600, groups: 15}
  let index = 0
  const server = http.createServer((req,res) => {
    if (req.url === '/v1/models') {
      res.writeHead(200, {'content-type':'application/json'})
      return res.end(JSON.stringify({object:'list',data:[{id:'local-stream',object:'model'}]}))
    }
    if (req.url !== '/v1/chat/completions' || req.method !== 'POST') { res.writeHead(404); res.end(); return }
    req.resume()
    req.once('end', () => {
      if (current) { res.writeHead(429); res.end(); return }
      current = res
      const id = ++index
      const {pattern, pace, startIn, hold} = config
      const words = chunks(pattern, config.groups), times = [], start = performance.now()
      events.push({id,phase:'request',at:Date.now(),pattern,count:words.length})
      res.writeHead(200, {'content-type':'text/event-stream','cache-control':'no-cache'})
      res.flushHeaders()
      const send = (delta,finish_reason=null) => {
        const payload = {
          id: 'chatcmpl-local-' + id, object:'chat.completion.chunk', created:Math.floor(Date.now()/1000),
          model:'local-stream', choices:[{index:0,delta,finish_reason}],
        }
        res.write('data: ' + JSON.stringify(payload) + '\n\n')
      }
      let timer, first
      const write = () => {
        if (times.length === 0) {
          first = hold ? performance.now() - start : startIn
          send({role:'assistant'})
          events.push({id,phase:'start',at:Date.now()})
        }
        if (times.length === words.length) {
          send({}, 'stop')
          res.write('data: ' + JSON.stringify({id:'chatcmpl-local-'+id,object:'chat.completion.chunk',created:Math.floor(Date.now()/1000),model:'local-stream',choices:[],usage:{prompt_tokens:137,completion_tokens:79,total_tokens:216}}) + '\n\n')
          res.end('data: [DONE]\n\n')
          events.push({id,phase:'end',at:Date.now(),times})
          current = null
          return
        }
        send({content: words[times.length]})
        times.push(Math.round(performance.now()-start))
        const remaining = first + times.length * pace - (performance.now()-start)
        timer = setTimeout(write, Math.max(2, remaining))
      }
      // In paired measurements the observer and the pointer must be ready
      // before the first fragment. A busy renderer may take seconds to arm.
      if (hold) release = () => { release = null; write() }
      else timer = setTimeout(write, startIn)
      res.once('close', () => {
        clearTimeout(timer)
        if (current === res) {
          release = null
          current = null
          events.push({id,phase:'aborted',at:Date.now(),sent:times.length})
        }
      })
    })
  })
  server.listen(0, '127.0.0.1')
  await once(server,'listening')
  return {
    port: server.address().port, events,
    configure(opts) {
      const groups = opts.groups ?? 15
      if (!Number.isInteger(groups) || groups < 1 || groups > 150) throw Error('Invalid fixture length')
      config = {...config, hold: false, ...opts, groups}
    },
    release() { if (!release) throw Error('Stream is not armed'); release() },
    async close() {
      const done = new Promise(resolve=>server.close(resolve))
      server.closeAllConnections()
      await done
    },
  }
}

async function sendFixture(page, lab) {
  if (!require('./rail-lab.cjs').isLabPage(lab, page.url()) || new URL(page.url()).hostname !== '127.0.0.1'
      || !lab.stream || (!lab.hostOnly && !await page.evaluate(() => typeof window.__railTasks === 'function')))
    throw Error('Only disposable loopback sessions may use this test')
  const composer = page.locator('[data-composer-card]')
  const model = composer.getByRole('button', {name:'选择模型，当前 Local Stream', exact:true})
  if (!await model.isVisible()) throw Error('The synthetic provider is not selected')
  await composer.locator('[contenteditable="true"]').fill('仅本地排版测试，请按样例输出。')
  await composer.getByRole('button',{name:'发送消息',exact:true}).click({timeout:20000})
}

async function exerciseStream(page, lab) {
  await sendFixture(page, lab)
  const until = Date.now() + 20000
  while (!lab.stream.events.some(x=>x.phase === 'start')) {
    if (Date.now() > until) throw Error('Missing local stream')
    await page.waitForTimeout(40)
  }
  const started = Date.now()
  const scrub = await scrubRail(page, 3)
  const stopped = Date.now()
  await page.waitForFunction(() => document.querySelector('[data-chat-turn="241"][data-chat-flow-kind="turn-tail"]') &&
    document.querySelector('[data-chat-flow]')?.textContent.includes('WIDGETS-OK'), null, {timeout:30000})
  const reply = await page.locator('[data-chat-flow-kind="assistant-step"]').last().innerText()
  const first = lab.stream.events.find(x=>x.phase==='start')
  const last = lab.stream.events.find(x=>x.phase==='end')
  // Starting a Playwright gesture during a reply does not prove a single
  // card actually moved until after the reply. Check both ends of each
  // renderer-side input/update pair against the server's clock.
  const { pairs, origin } = scrub.data
  const live = first && last ? pairs.filter(([input, update]) =>
    origin + input >= first.at && origin + update <= last.at) : []
  const span = live.length ? live.at(-1)[1] - live[0][1] : 0
  const gap = await page.locator('[data-conversation-scroll]').evaluate(sc => sc.scrollHeight - sc.scrollTop - sc.clientHeight)
  return {
    events:lab.stream.events, started, stopped, gap, scrub,
    overlap: span > 0, updatesDuringStream: live.length, updateSpanMs: +span.toFixed(2),
    paragraphs:reply.split('核对记录').length - 1, lists:reply.split('第二项已确认。').length - 1,
    complete:!!last && last.times.length === 153 && reply.includes('WIDGETS-OK'),
  }
}

module.exports = { streamConfig, startStream, sendFixture, exerciseStream }
