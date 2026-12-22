import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  extractClubArticles,
  normalizeArticleUrl,
  formatClubDate,
} from '../src/modules/clubNews/parseArticles.js';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { CANVA_VISUALS } from '../src/utils/canvaAssets.js';
import { CANVA_SLOTS } from '../src/utils/brand.js';

test('le scrape club lit le lien parent et n’invente rien si la page est vide', () => {
  const html = `
    <a href="/actualites/ligue-1/exemple">
      <div class="card-news">
        <h3 class="card-news__title">Titre réel</h3>
        <img src="/photo.jpg" />
      </div>
    </a>`;
  const articles = extractClubArticles(html, 'https://www.staderennais.com/actualites');
  assert.equal(articles.length, 1);
  assert.equal(articles[0].title, 'Titre réel');
  assert.equal(articles[0].link, 'https://www.staderennais.com/actualites/ligue-1/exemple');
  assert.equal(articles[0].image, 'https://www.staderennais.com/photo.jpg');
  assert.deepEqual(extractClubArticles('<html></html>'), []);
});

test('normalizeArticleUrl retire #hash, slash final et paramètres de suivi', () => {
  assert.equal(
    normalizeArticleUrl('/actualites/mon-article/?utm_source=x&fbclid=123&gclid=456&mc_cid=7&ref=tw&page=2#top'),
    'https://www.staderennais.com/actualites/mon-article?page=2'
  );
  assert.equal(normalizeArticleUrl('javascript:alert(1)'), null);
  assert.equal(normalizeArticleUrl(''), null);
});

test('formatClubDate formate en français heure de Paris et ignore les dates invalides', () => {
  assert.equal(formatClubDate('2026-11-05T14:33:02.686Z'), '5 novembre 2026');
  // 22h30 UTC en août = 00h30 à Paris le lendemain (UTC+2).
  assert.equal(formatClubDate('2026-08-15T22:30:00Z'), '16 août 2026');
  assert.equal(formatClubDate(''), '');
  assert.equal(formatClubDate('pas une date'), '');
});

test('le scrape club valide http(s) sur les images et lit data-src', () => {
  const html = `
    <a href="/actualites/carte-data-src">
      <div class="card-news">
        <h3 class="card-news__title">Article lazy image</h3>
        <img data-src="https://cdn.example.com/photo.webp" />
      </div>
    </a>
    <a href="/actualites/carte-image-invalide">
      <div class="card-news">
        <h3 class="card-news__title">Article image data uri</h3>
        <img src="data:image/png;base64,AAAA" />
      </div>
    </a>`;
  const articles = extractClubArticles(html, 'https://www.staderennais.com/actualites');
  assert.equal(articles.length, 2);
  assert.equal(articles[0].image, 'https://cdn.example.com/photo.webp');
  assert.equal(articles[1].image, null);
});

test('le fallback de scrape exclut header, nav, footer et les chemins pagination/catégorie/tag', () => {
  const html = `
    <header><a href="/actualites/lien-header"><h3>Titre dans le header</h3></a></header>
    <nav><a href="/actualites/lien-nav"><h3>Titre dans la navigation</h3></a></nav>
    <footer><a href="/actualites/lien-footer"><h3>Titre dans le footer</h3></a></footer>
    <main>
      <a href="/actualites/page/2"><h3>Pagination suivante</h3></a>
      <a href="/actualites/categorie/club"><h3>Catégorie club du SRFC</h3></a>
      <a href="/actualites/tag/u19"><h3>Tag U19 académie</h3></a>
      <a href="/actualites/victoire-rennes"><h3>Belle victoire du Stade Rennais</h3></a>
      <a href="/actualites/court"><h3>Court</h3></a>
    </main>`;
  const articles = extractClubArticles(html, 'https://www.staderennais.com/actualites');
  assert.equal(articles.length, 1);
  assert.equal(articles[0].link, 'https://www.staderennais.com/actualites/victoire-rennes');
});

test('les quatre visuels Canva ont un usage, un lien et un fichier inclus', () => {
  assert.deepEqual(Object.keys(CANVA_VISUALS), ['aide', 'habillage', 'bienvenue', 'matchday']);
  const expected = ['visuel-1.png', 'visuel-2.png', 'visuel-3.png', 'visuel-4.png'];
  Object.values(CANVA_VISUALS).forEach((visual, index) => {
    assert.equal(visual.file, expected[index]);
    assert.match(visual.editUrl, /^https:\/\/www\.canva\.com\/d\//);
    assert.equal(existsSync(path.join(process.cwd(), 'src/assets/canva', visual.file)), true);
  });
  for (const rel of Object.values(CANVA_SLOTS)) {
    assert.equal(existsSync(path.join(process.cwd(), rel)), true, rel);
  }
});
