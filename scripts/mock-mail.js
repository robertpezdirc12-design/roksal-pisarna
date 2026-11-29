const http = require('http');
const fs = require('fs');
http.createServer((req, res) => {
  let b = '';
  req.on('data', (c) => { b += c; });
  req.on('end', () => {
    fs.appendFileSync('/tmp/mock-mail.log', new Date().toISOString() + ' ' + req.method + ' ' + req.url + ' ' + b + '\n');
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end('{"ok":true}');
  });
}).listen(4999, '0.0.0.0', () => console.log('mock mail on 4999'));
