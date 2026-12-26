import test from 'node:test'
import assert from 'node:assert/strict'
import { minifyHtml } from './htmlmin.js'
import { minifyXml } from './xmlmin.js'

test('removes comments and inter-tag whitespace but protects raw text', () => {
  const html = `<!doctype html>
  <div class="a">
    <!-- remove me -->
    <pre>  keep
      this  </pre>
    <p>Hello <b>world</b></p>
  </div>`
  const out = minifyHtml(html)
  assert.equal(out.includes('remove me'), false)
  assert.equal(out.includes('<pre>  keep\n      this  </pre>'), true)
  assert.equal(out.includes('> <p>'), false)
  assert.equal(out.includes('Hello <b>world</b>'), true)
})

test('keeps conditional comments', () => {
  const out = minifyHtml('<!--[if IE]><i></i><![endif]--><p>x</p>')
  assert.equal(out.includes('[if IE]'), true)
})

test('minifies XML and protects CDATA', () => {
  const xml = `<root>
    <!-- drop -->
    <item>  text  </item>
    <data><![CDATA[ a  b ]]></data>
  </root>`
  const out = minifyXml(xml)
  assert.equal(out.includes('drop'), false)
  assert.equal(out.includes('<item>  text  </item>'), true)
  assert.equal(out.includes('<![CDATA[ a  b ]]>'), true)
})
