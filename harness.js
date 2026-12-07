#!/usr/bin/env node
'use strict';
/*
  sf-harness - local offline viewer for Salesforce DX projects.

  Usage:  node harness.js <projectRoot> [--port=3333] [--host=127.0.0.1] [--data=<dir>] [--no-open]

  Reads the project folder (Aura, LWC, static resources, labels, Apex, objects, record pages)
  and serves a viewer on localhost. Never writes to the project folder and never contacts an org.
  Sample data you edit in the viewer is stored in the data folder (default: .harness-data/ next to this file).
*/
const path = require('path');
const crypto = require('crypto');
const { execFile } = require('child_process');
const { Project } = require('./lib/project');
const { createServer } = require('./lib/server');

const FLAGS = {}, POS = [];
for (const a of process.argv.slice(2)) {
  const m = a.match(/^--([\w-]+)(?:=([\s\S]*))?$/);
  if (m) FLAGS[m[1]] = m[2] === undefined ? true : m[2]; else POS.push(a);
}
if (FLAGS.help || FLAGS.h || !POS[0]) {
  console.log('Usage: node harness.js <projectRoot> [--port=3333] [--host=127.0.0.1] [--data=<dir>] [--no-open]');
  process.exit(POS[0] ? 0 : 1);
}

const root = path.resolve(POS[0]);
let project;
try {
  project = new Project(root);
} catch (e) {
  console.error('Could not read project: ' + e.message);
  process.exit(1);
}
const cat = project.catalog();
const id = crypto.createHash('sha1').update(root).digest('hex').slice(0, 8);
const dataDir = path.resolve(FLAGS.data || path.join(__dirname, '.harness-data', path.basename(root) + '-' + id));
const port = +FLAGS.port || 3333;
const host = FLAGS.host || '127.0.0.1';

const server = createServer(project, { dataDir });
server.on('error', (e) => {
  if (e.code === 'EADDRINUSE') console.error(`Port ${port} is busy. Try --port=${port + 1}`);
  else console.error(e.message);
  process.exit(1);
});
server.listen(port, host, () => {
  const url = `http://${host === '0.0.0.0' ? 'localhost' : host}:${port}/`;
  console.log('');
  console.log(`  Project : ${root}`);
  console.log(`  Found   : ${cat.counts.aura} Aura, ${cat.counts.lwc} LWC, ${cat.counts.resources} static resources, ` +
    `${cat.counts.labels} labels, ${cat.counts.classes} Apex classes, ${cat.counts.objects} objects, ${cat.counts.flexipages} record pages (${project.scanMs} ms)`);
  console.log(`  Data    : ${dataDir}`);
  console.log(`  Viewer  : ${url}`);
  console.log('');
  console.log('  Press Ctrl+C to stop.');
  if (!FLAGS['no-open']) {
    const cmd = process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'cmd' : 'xdg-open';
    const args = process.platform === 'win32' ? ['/c', 'start', '', url] : [url];
    execFile(cmd, args, () => {});
  }
});
