// The Pantry Atlas
// A single-page site that uses the URL hash for navigation:
//   #/                   list of countries
//   #/country/Italian    dishes from one country
//   #/recipe/52772       one recipe, with text or video
//
// Data comes from TheMealDB (free public test key "1").
// https://www.themealdb.com/api.php

const API_BASE = 'https://www.themealdb.com/api/json/v1/1';

// The countries shown on the home page for now. These names must match the
// area names TheMealDB uses. To show more countries later, add names here.
const FEATURED_COUNTRIES = ['Italian', 'Japanese', 'Mexican', 'Indian', 'Thai'];

const view = document.getElementById('view');
const main = document.getElementById('main');
const statusRegion = document.getElementById('status');

// Each navigation gets a number. If a slower request finishes after the user
// has moved on, its result is ignored so the wrong page never appears.
let currentRender = 0;

// ---------- Small helpers ----------

async function fetchJson(path) {
  const response = await fetch(`${API_BASE}${path}`);
  if (!response.ok) {
    throw new Error(`Request failed with status ${response.status}`);
  }
  return response.json();
}

// Build elements with textContent rather than innerHTML, so text from the API
// can never run as markup.
function createElement(tag, options = {}, children = []) {
  const node = document.createElement(tag);
  if (options.className) node.className = options.className;
  if (options.text !== undefined) node.textContent = options.text;
  for (const [name, value] of Object.entries(options.attributes ?? {})) {
    node.setAttribute(name, value);
  }
  node.append(...children.filter(Boolean));
  return node;
}

function setStatus(message) {
  statusRegion.textContent = message;
}

function setView(nodes, title) {
  view.replaceChildren(...nodes);
  document.title = title ? `${title} | The Pantry Atlas` : 'The Pantry Atlas';
  main.focus();
}

function safeDecode(text) {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

function breadcrumb(items) {
  const listItems = items.map((item) =>
    item.href
      ? createElement('li', {}, [createElement('a', { text: item.label, attributes: { href: item.href } })])
      : createElement('li', { text: item.label, attributes: { 'aria-current': 'page' } })
  );
  return createElement('nav', { className: 'breadcrumb', attributes: { 'aria-label': 'Breadcrumb' } }, [
    createElement('ol', {}, listItems),
  ]);
}

function messageBox(text, extra = []) {
  return createElement('div', { className: 'message' }, [
    createElement('p', { text }),
    ...extra,
  ]);
}

// ---------- Routing ----------

function parseRoute() {
  const path = location.hash.replace(/^#\/?/, '');
  const [kind, ...rest] = path.split('/');
  const value = rest.map(safeDecode).join('/');

  if (kind === 'country' && value) return { type: 'country', area: value };
  if (kind === 'recipe' && value) return { type: 'recipe', id: value };
  return { type: 'home' };
}

async function route() {
  const renderId = ++currentRender;
  const target = parseRoute();
  setStatus('Loading');

  try {
    if (target.type === 'country') {
      await showCountry(target.area, renderId);
    } else if (target.type === 'recipe') {
      await showRecipe(target.id, renderId);
    } else {
      await showCountries(renderId);
    }
  } catch (error) {
    if (renderId !== currentRender) return;
    console.error(error);
    setView(
      [
        createElement('h1', { text: 'Something went wrong' }),
        messageBox('We could not load this page. Check your internet connection and try again.', [
          createElement('p', {}, [
            createElement('a', {
              className: 'text-link',
              text: 'Back to countries',
              attributes: { href: '#/' },
            }),
          ]),
        ]),
      ],
      'Error'
    );
    setStatus('Could not load the page.');
  }
}

// ---------- Page: countries ----------

async function showCountries(renderId) {
  const data = await fetchJson('/list.php?a=list');
  if (renderId !== currentRender) return;

  const areas = (data.meals ?? [])
    .map((meal) => meal.strArea)
    .filter((area) => Boolean(area) && FEATURED_COUNTRIES.includes(area))
    .sort((a, b) => a.localeCompare(b));

  const items = areas.map((area) => {
    const link = createElement('a', {
      className: 'card',
      text: area,
      attributes: { href: `#/country/${encodeURIComponent(area)}` },
    });
    const li = createElement('li', {}, [link]);
    return { area, li };
  });

  const list = createElement('ul', { className: 'grid' }, items.map((item) => item.li));

  const input = createElement('input', {
    attributes: { type: 'search', id: 'country-filter', placeholder: 'For example, Japan' },
  });

  input.addEventListener('input', () => {
    const query = input.value.trim().toLowerCase();
    let shown = 0;
    for (const item of items) {
      const match = item.area.toLowerCase().includes(query);
      item.li.hidden = !match;
      if (match) shown += 1;
    }
    setStatus(shown === 0 ? 'No countries match your search.' : `${shown} countries shown`);
  });

  const filter = createElement('div', { className: 'filter' }, [
    createElement('label', { text: 'Find a country', attributes: { for: 'country-filter' } }),
    input,
  ]);

  setView(
    [
      createElement('h1', { text: 'Countries' }),
      createElement('p', {
        className: 'lede',
        text: 'Pick a country to see the dishes it is known for.',
      }),
      filter,
      list,
    ],
    'Countries'
  );
  setStatus(`${areas.length} countries`);
}

// ---------- Page: dishes from one country ----------

async function showCountry(area, renderId) {
  const data = await fetchJson(`/filter.php?a=${encodeURIComponent(area)}`);
  if (renderId !== currentRender) return;

  const meals = data.meals ?? [];
  const heading = createElement('h1', { text: area });
  const crumbs = breadcrumb([{ label: 'Countries', href: '#/' }, { label: area }]);

  if (meals.length === 0) {
    setView(
      [
        crumbs,
        heading,
        messageBox(`No dishes are listed for ${area} yet.`, [
          createElement('p', {}, [
            createElement('a', {
              className: 'text-link',
              text: 'Choose another country',
              attributes: { href: '#/' },
            }),
          ]),
        ]),
      ],
      area
    );
    setStatus(`No dishes found for ${area}.`);
    return;
  }

  const cards = meals.map((meal) =>
    createElement('li', {}, [
      createElement('a', { className: 'dish-card', attributes: { href: `#/recipe/${meal.idMeal}` } }, [
        createElement('img', {
          attributes: { src: meal.strMealThumb, alt: '', loading: 'lazy' },
        }),
        createElement('h2', { text: meal.strMeal }),
      ]),
    ])
  );

  setView(
    [
      crumbs,
      heading,
      createElement('p', { className: 'lede', text: 'Choose a dish to open its recipe.' }),
      createElement('ul', { className: 'grid' }, cards),
    ],
    area
  );
  setStatus(`${meals.length} dishes from ${area}`);
}

// ---------- Page: one recipe ----------

function extractIngredients(meal) {
  const ingredients = [];
  for (let i = 1; i <= 20; i += 1) {
    const name = (meal[`strIngredient${i}`] ?? '').trim();
    const measure = (meal[`strMeasure${i}`] ?? '').trim();
    if (name) {
      ingredients.push(measure ? `${measure} ${name}` : name);
    }
  }
  return ingredients;
}

function splitSteps(text) {
  return (text ?? '')
    .split(/\r?\n+/)
    .map((step) => step.trim())
    .filter(Boolean);
}

function extractYouTubeId(url) {
  if (!url) return null;
  const match = url.match(/(?:v=|youtu\.be\/)([A-Za-z0-9_-]{11})/);
  return match ? match[1] : null;
}

function ingredientList(ingredients) {
  return createElement(
    'ul',
    { className: 'ingredients' },
    ingredients.map((item) => createElement('li', { text: item }))
  );
}

async function showRecipe(id, renderId) {
  const data = await fetchJson(`/lookup.php?i=${encodeURIComponent(id)}`);
  if (renderId !== currentRender) return;

  const meal = data.meals?.[0];
  if (!meal) {
    setView(
      [
        createElement('h1', { text: 'Recipe not found' }),
        messageBox('This recipe is not in the collection.', [
          createElement('p', {}, [
            createElement('a', { className: 'text-link', text: 'Back to countries', attributes: { href: '#/' } }),
          ]),
        ]),
      ],
      'Recipe not found'
    );
    setStatus('Recipe not found.');
    return;
  }

  const ingredients = extractIngredients(meal);
  const steps = splitSteps(meal.strInstructions);
  const videoId = extractYouTubeId(meal.strYoutube);
  const hasArea = Boolean(meal.strArea);
  const crumbItems = [{ label: 'Countries', href: '#/' }];
  if (hasArea) crumbItems.push({ label: meal.strArea, href: `#/country/${encodeURIComponent(meal.strArea)}` });
  crumbItems.push({ label: meal.strMeal });

  // Read panel: ingredients and numbered steps, like a cookbook page.
  const readPanel = createElement('section', {
    attributes: { id: 'read-panel', 'aria-label': 'Written recipe' },
  }, [
    createElement('h2', { text: 'Ingredients' }),
    ingredients.length
      ? ingredientList(ingredients)
      : createElement('p', { text: 'No ingredients are listed for this recipe.' }),
    createElement('h2', { text: 'Method' }),
    steps.length
      ? createElement('ol', { className: 'method' }, steps.map((step) => createElement('li', { text: step })))
      : createElement('p', { text: 'No steps are listed for this recipe.' }),
  ]);

  // Watch panel: the video, with the ingredients alongside so you can prepare first.
  const watchChildren = [];
  if (videoId) {
    watchChildren.push(
      createElement('div', { className: 'video-frame' }, [
        createElement('iframe', {
          attributes: {
            src: `https://www.youtube-nocookie.com/embed/${videoId}`,
            title: `Video: ${meal.strMeal}`,
            allow: 'accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture',
            allowfullscreen: '',
            loading: 'lazy',
            referrerpolicy: 'strict-origin-when-cross-origin',
          },
        }),
      ]),
      createElement('p', {}, [
        createElement('a', {
          className: 'text-link',
          text: 'Watch on YouTube',
          attributes: {
            href: `https://www.youtube.com/watch?v=${videoId}`,
            target: '_blank',
            rel: 'noopener',
          },
        }),
      ])
    );
  } else {
    watchChildren.push(createElement('p', { text: 'No video is available for this recipe. Use the written method.' }));
  }

  const watchPanel = createElement(
    'section',
    { attributes: { id: 'watch-panel', 'aria-label': 'Video', hidden: '' } },
    watchChildren
  );

  // Toggle between the two views.
  const readButton = createElement('button', {
    text: 'Read recipe',
    attributes: { type: 'button', 'aria-pressed': 'true', 'aria-controls': 'read-panel' },
  });
  const watchButton = createElement('button', {
    text: 'Watch video',
    attributes: {
      type: 'button',
      'aria-pressed': 'false',
      'aria-controls': 'watch-panel',
    },
  });
  if (!videoId) watchButton.disabled = true;

  function showPanel(mode) {
    const watching = mode === 'watch';
    readPanel.hidden = watching;
    watchPanel.hidden = !watching;
    readButton.setAttribute('aria-pressed', String(!watching));
    watchButton.setAttribute('aria-pressed', String(watching));
  }

  readButton.addEventListener('click', () => showPanel('read'));
  watchButton.addEventListener('click', () => showPanel('watch'));

  const toggle = createElement(
    'div',
    { className: 'toggle', attributes: { role: 'group', 'aria-label': 'Choose how to follow this recipe' } },
    [readButton, watchButton]
  );

  const article = createElement('article', { className: 'recipe' }, [
    breadcrumb(crumbItems),
    createElement('h1', { text: meal.strMeal }),
    createElement('p', {
      className: 'meta',
      text: [meal.strArea, meal.strCategory].filter(Boolean).join(', '),
    }),
    meal.strMealThumb
      ? createElement('img', {
          className: 'hero',
          attributes: { src: meal.strMealThumb, alt: `Photo of ${meal.strMeal}` },
        })
      : null,
    toggle,
    readPanel,
    watchPanel,
  ]);

  setView([article], meal.strMeal);
  setStatus(`Recipe for ${meal.strMeal} loaded.`);
}

// ---------- Start ----------

window.addEventListener('hashchange', route);
route();
