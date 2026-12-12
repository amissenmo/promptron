import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatCleanHeaderUserName,
  parseGeneratedEditorialCoverSvg,
} from './uiHelpers';
import { createBlogCoverSvgDataUrl } from './saasStore';

test('formatCleanHeaderUserName strips Persian and English parenthetical role suffixes', () => {
  assert.equal(
    formatCleanHeaderUserName('امیرحسین مرادی (مدیر کل سیستم)'),
    'امیرحسین مرادی'
  );
  assert.equal(
    formatCleanHeaderUserName('Amirhossein Moradi (System Admin)'),
    'Amirhossein Moradi'
  );
  assert.equal(
    formatCleanHeaderUserName('Sara Karimi'),
    'Sara Karimi'
  );
});

test('formatCleanHeaderUserName handles fullwidth parentheses, whitespace, and empty values', () => {
  assert.equal(
    formatCleanHeaderUserName('  Reza  （Admin）  '),
    'Reza'
  );
  assert.equal(formatCleanHeaderUserName('', 'Guest'), 'Guest');
  assert.equal(formatCleanHeaderUserName(null, 'User'), 'User');
  assert.equal(formatCleanHeaderUserName(undefined, 'Member'), 'Member');
});

test('parseGeneratedEditorialCoverSvg extracts metadata from Promptron generated SVG covers', () => {
  const coverUrl = createBlogCoverSvgDataUrl({
    kicker: 'PROMPT ARCHITECTURE',
    title: 'Smart Model Routing & Token Optimization',
    primaryColor: '#1D4ED8',
    secondaryColor: '#3B82F6',
  });

  const parsed = parseGeneratedEditorialCoverSvg(coverUrl);
  assert.ok(parsed, 'Expected generated editorial cover SVG to be parsed');
  assert.equal(parsed.isEditorialSvg, true);
  assert.equal(parsed.kicker, 'PROMPT ARCHITECTURE');
  assert.equal(parsed.title, 'Smart Model Routing & Token Optimization');
  assert.equal(
    parsed.subtitle,
    'Promptron Editorial • AI Architecture & Prompt Engineering'
  );
  assert.equal(parsed.primaryColor, '#1D4ED8');
  assert.equal(parsed.secondaryColor, '#3B82F6');
});

test('parseGeneratedEditorialCoverSvg returns null for external images and non-editorial SVGs', () => {
  assert.equal(
    parseGeneratedEditorialCoverSvg('https://example.com/photo.jpg'),
    null
  );
  assert.equal(
    parseGeneratedEditorialCoverSvg('data:image/png;base64,iVBORw0KGgo='),
    null
  );
  assert.equal(
    parseGeneratedEditorialCoverSvg(
      `data:image/svg+xml;utf8,${encodeURIComponent('<svg><text>Custom Graphic</text></svg>')}`
    ),
    null
  );
  assert.equal(parseGeneratedEditorialCoverSvg(null), null);
});
