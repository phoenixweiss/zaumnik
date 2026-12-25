import { readFileSync } from 'node:fs'

import { expect, test } from '@playwright/test'

const projectVersion = readFileSync(
  new URL('../../VERSION', import.meta.url),
  'utf8',
).trim()

test('показывает фирменное написание, большой поиск и алфавит', async ({
  page,
}, testInfo) => {
  const siteUrl = testInfo.config.metadata.siteUrl
  const base = new URL(siteUrl).pathname
  await page.goto('./')

  await expect(page).toHaveTitle(/Заумник/)
  await expect(
    page.getByRole('link', { name: 'Заумникъ — на главную' }),
  ).toBeVisible()
  await expect(
    page.getByRole('heading', {
      name: 'Слова, которые интересно узнать.',
    }),
  ).toHaveCSS('font-family', /Merriweather/)
  await expect(page.locator('link[rel="icon"]')).toHaveAttribute(
    'href',
    `${base}favicon.svg`,
  )
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
    'content',
    `${siteUrl}social-card.png`,
  )
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    'href',
    siteUrl,
  )
  await expect(page.locator('meta[property="og:url"]')).toHaveAttribute(
    'content',
    siteUrl,
  )
  await expect(page.locator('meta[name="twitter:image"]')).toHaveAttribute(
    'content',
    `${siteUrl}social-card.png`,
  )
  await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute(
    'content',
    'summary_large_image',
  )
  await expect(page.getByRole('searchbox')).toHaveAttribute(
    'placeholder',
    /^Например, .+/,
  )
  await expect(page.getByRole('button', { name: 'Найти' })).toBeVisible()
  await expect(page.getByText('слово или смысл', { exact: true })).toHaveCount(
    0,
  )
  await expect(
    page.getByRole('button', { name: 'А', exact: true }),
  ).toBeVisible()
  await expect(
    page.getByRole('button', { name: 'Э', exact: true }),
  ).toBeVisible()
})

test('открывает прямую ссылку после перезагрузки и загружает ресурсы сайта', async ({
  page,
}, testInfo) => {
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('requestfailed', (request) => errors.push(request.url()))
  page.on('response', (response) => {
    if (response.status() >= 400)
      errors.push(`${response.status()} ${response.url()}`)
  })

  await page.goto('./#/word/аберрация')
  await expect(page.locator('.word-detail')).toBeVisible()
  await page.reload()
  await expect(page.locator('.word-detail')).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  expect(
    await page.evaluate(() =>
      document.fonts.check('16px "Merriweather Variable"'),
    ),
  ).toBe(true)

  for (const [file, type] of [
    ['favicon.svg', 'image/svg+xml'],
    ['social-card.png', 'image/png'],
  ]) {
    const response = await page.request.get(
      new URL(file, testInfo.project.use.baseURL).href,
    )
    expect(response.ok()).toBe(true)
    expect(response.headers()['content-type']).toContain(type)
  }

  expect(errors).toEqual([])
})

test('показывает крупную багровую кнопку очистки поиска', async ({ page }) => {
  await page.goto('./')

  const search = page.getByRole('searchbox')
  await search.fill('слово')

  const clear = page.getByRole('button', { name: 'Очистить поиск' })
  await expect(clear).toBeVisible()
  await expect(clear).toHaveCSS('color', 'rgb(185, 88, 54)')
  await clear.click()
  await expect(search).toHaveValue('')
  await expect(clear).toHaveCount(0)
})

test('открывает слово из подсказки при отправке пустого поиска', async ({
  page,
}) => {
  await page.goto('./')

  const search = page.getByRole('searchbox')
  const placeholder = await search.getAttribute('placeholder')
  const suggestedWord = placeholder.replace(/^Например, /, '')

  await page.getByRole('button', { name: 'Найти' }).click()

  await expect(page).toHaveURL(/#\/word\/[^/]+$/)
  const heading = page.locator('.word-detail').getByRole('heading')
  await expect(heading).toBeVisible()
  expect((await heading.textContent()).toLocaleLowerCase('ru-RU')).toBe(
    suggestedWord.toLocaleLowerCase('ru-RU'),
  )
})

test('предлагает подходящие слова и поддерживает выбор с клавиатуры', async ({
  page,
}) => {
  await page.goto('./')

  const search = page.getByRole('searchbox')
  await search.fill('абер')

  const suggestions = page.getByRole('listbox', { name: 'Подходящие слова' })
  await expect(suggestions).toBeVisible()
  await expect(suggestions.getByRole('option')).toHaveCount(1)
  await expect(suggestions.getByRole('option').first()).toHaveText('Аберрация')

  await search.press('ArrowDown')
  await search.press('Enter')
  await expect(search).toHaveValue('Аберрация')
  await expect(suggestions).toHaveCount(0)
  await expect(page).toHaveURL(/#\/word\/[^/]+$/)
  await expect(page.locator('.word-detail').getByRole('heading')).toHaveText(
    'Аберрация',
  )
})

test('закрывает автоподсказки после отправки поиска по Enter', async ({
  page,
}) => {
  await page.goto('./')

  const search = page.getByRole('searchbox')
  await search.fill('а')
  const suggestions = page.getByRole('listbox', { name: 'Подходящие слова' })
  await expect(suggestions).toBeVisible()

  await search.press('Enter')

  await expect(suggestions).toHaveCount(0)
  await expect(page.locator('.word-list-panel')).toBeVisible()
})

test('ищет не только по названию, но и по тексту определения', async ({
  page,
}) => {
  await page.goto('./')

  const search = page.getByRole('searchbox')
  await search.fill('искажения изображения')
  await search.press('Enter')

  const list = page.locator('.word-list-panel')
  await expect(list).toBeVisible()
  await expect(list.locator('.word-row')).toHaveCount(1)
  await expect(list.locator('.word-row')).toContainText('Аберрация')
})

test('показывает слова по букве и открывает словарную статью', async ({
  page,
}) => {
  await page.goto('./')

  const letter = page.getByRole('button', { name: 'Б', exact: true })
  await letter.click()

  const list = page.locator('.word-list-panel')
  await expect(letter).toHaveAttribute('aria-pressed', 'true')
  await expect(list).toBeVisible()
  await expect(list.locator('.word-row')).toHaveCount(5)
  await expect(list.locator('.word-row').first()).toContainText(/^Б/)

  await list.locator('.word-row').first().click()
  await expect(page).toHaveURL(/#\/word\//)
  await expect(page.locator('.word-detail')).toBeVisible()
  await expect(list).toHaveCount(0)
})

test('кнопка другого слова не возвращает текущую статью', async ({ page }) => {
  await page.goto('./#/word/аберрация')

  const detail = page.locator('.word-detail')
  const heading = detail.getByRole('heading')
  await expect(heading).toHaveText('Аберрация')

  await detail.getByRole('button', { name: 'Другое слово' }).click()

  await expect(heading).not.toHaveText('Аберрация')
  await expect(page).not.toHaveURL(
    /#\/word\/%D0%B0%D0%B1%D0%B5%D1%80%D1%80%D0%B0%D1%86%D0%B8%D1%8F$/,
  )
})

test('связывает кринж и испанский стыд без блока синонимов', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('./#/word/кринж')

  const detail = page.locator('.word-detail')
  const related = detail.getByRole('region', { name: 'Рядом по смыслу' })
  await expect(detail.getByRole('region', { name: 'Синонимы' })).toHaveCount(0)
  await related.getByRole('button', { name: /Испа́нский сты́д/ }).click()

  await expect(detail.getByRole('heading')).toHaveText('Испанский стыд')
  await expect(detail.getByRole('heading').locator('.stress-mark')).toHaveText([
    'а',
    'ы',
  ])
  await expect(detail.getByRole('region', { name: 'Синонимы' })).toHaveCount(0)
  const layout = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    content: document.documentElement.scrollWidth,
  }))
  expect(layout.content).toBeLessThanOrEqual(layout.viewport)

  await related.getByRole('button', { name: /Кри́нж/ }).click()
  await expect(detail.getByRole('heading')).toHaveText('Кринж')
})

test('копирует прямую ссылку на словарную статью', async ({ page }) => {
  await page.addInitScript(() => {
    window.__copiedWordLink = ''
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: async (value) => {
          window.__copiedWordLink = value
        },
      },
    })
  })
  await page.goto('./#/word/дежавю')

  const copy = page.locator('.copy-link-button')
  await expect(copy).toHaveAttribute(
    'aria-label',
    'Скопировать ссылку на слово «Дежавю»',
  )
  await copy.click()

  await expect(copy).toHaveText(/Ссылка скопирована/)
  await expect
    .poll(() => page.evaluate(() => window.__copiedWordLink))
    .toBe(page.url())
})

test('делит словарную карточку на основную и справочную колонки', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto('./#/word/диссонанс')

  const [mainBox, asideBox, relationsBox] = await Promise.all([
    page.locator('.detail-main').boundingBox(),
    page.getByRole('complementary', { name: 'Связи слова' }).boundingBox(),
    page.getByRole('region', { name: 'Рядом по смыслу' }).boundingBox(),
  ])

  expect(mainBox.x + mainBox.width).toBeLessThan(asideBox.x)
  expect(mainBox.width / asideBox.width).toBeGreaterThan(1.8)
  expect(mainBox.width / asideBox.width).toBeLessThan(2.2)
  expect(relationsBox.width).toBeLessThanOrEqual(asideBox.width)
})

test('показывает связи и не расширяет карточку на узком экране', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('./#/word/диссонанс')

  const relations = page.getByRole('region', { name: 'Рядом по смыслу' })
  await expect(relations).toBeVisible()
  await expect(relations.getByRole('button')).toContainText(
    'Когнитивный диссонанс',
  )

  const mainBox = await page.locator('.detail-main').boundingBox()
  const asideBox = await page
    .getByRole('complementary', { name: 'Связи слова' })
    .boundingBox()
  expect(asideBox.y).toBeGreaterThan(mainBox.y)
  expect(Math.abs(asideBox.x - mainBox.x)).toBeLessThanOrEqual(1)

  const viewportWidth = await page.evaluate(() => ({
    inner: window.innerWidth,
    content: document.documentElement.scrollWidth,
  }))
  expect(viewportWidth.content).toBeLessThanOrEqual(viewportWidth.inner)

  const synonyms = page.getByRole('region', { name: 'Синонимы' })
  const antonyms = page.getByRole('region', { name: 'Антонимы' })
  const [synonymBox, antonymBox, footerBox] = await Promise.all([
    synonyms.boundingBox(),
    antonyms.boundingBox(),
    page.locator('.detail-footer').boundingBox(),
  ])

  expect(synonymBox.y + synonymBox.height).toBeLessThan(antonymBox.y)
  expect(
    footerBox.y -
      Math.max(
        synonymBox.y + synonymBox.height,
        antonymBox.y + antonymBox.height,
      ),
  ).toBeGreaterThanOrEqual(36)

  const layout = await page.evaluate(() => {
    const detail = document
      .querySelector('.word-detail')
      .getBoundingClientRect()
    return {
      detailLeft: detail.left,
      detailRight: detail.right,
      pageWidth: document.documentElement.clientWidth,
      scrollWidth: document.documentElement.scrollWidth,
    }
  })

  expect(layout.detailLeft).toBeGreaterThanOrEqual(0)
  expect(layout.detailRight).toBeLessThanOrEqual(layout.pageWidth)
  expect(layout.scrollWidth).toBe(layout.pageWidth)
})

test('ставит знак ударения над самой гласной', async ({ page }) => {
  await page.goto('./#/word/дежавю')

  const heading = page.locator('.word-detail').getByRole('heading')
  const word = heading.locator('.word-name')

  await expect(heading).toHaveText('Дежавю')
  await expect(word).toHaveAttribute('aria-label', 'Дежавю́')
  await expect(word.locator('.stress-mark')).toHaveText('ю')
})

test('не поднимает ударение в поисковой подсказке слишком высоко', async ({
  page,
}) => {
  await page.goto('./')

  await page.getByRole('searchbox').fill('деж')
  const stressMark = page
    .getByRole('listbox', { name: 'Подходящие слова' })
    .locator('.stress-mark')

  await expect(stressMark).toHaveText('ю')
  const accentTop = await stressMark.evaluate((element) =>
    Number.parseFloat(getComputedStyle(element, '::after').top),
  )
  expect(accentTop).toBeGreaterThanOrEqual(0)
})

test('убирает подзаголовок статьи и выравнивает слово с буквой', async ({
  page,
}) => {
  await page.goto('./#/word/дежавю')

  const detail = page.locator('.word-detail')
  await expect(detail).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  await expect(
    detail.getByText('Словарная статья', { exact: true }),
  ).toHaveCount(0)

  // Оба замера — в одном кадре: плавный скролл меняет viewport-координаты.
  const centerDifference = await detail
    .locator('.detail-heading')
    .evaluate((header) => {
      const letter = header
        .querySelector('.word-letter')
        .getBoundingClientRect()
      const heading = header.querySelector('h2').getBoundingClientRect()
      return Math.abs(
        letter.y + letter.height / 2 - heading.y - heading.height / 2,
      )
    })
  expect(centerDifference).toBeLessThanOrEqual(3)
})

test('объясняет отсутствие слова с известной буквой и предлагает его добавить', async ({
  page,
}) => {
  await page.goto('./#/word/прокрастинация')

  const missingWord = page.locator('.missing-word')
  await expect(missingWord).toBeVisible()
  await expect
    .poll(() => page.evaluate(() => window.scrollY))
    .toBeGreaterThan(0)
  await expect(missingWord.getByRole('heading')).toHaveText('«Прокрастинация»')
  await expect(missingWord).toContainText('Возможно, в написании есть опечатка')

  const issue = missingWord.getByRole('link', {
    name: /Предложить слово в Issue/,
  })
  await expect(issue).toHaveAttribute(
    'href',
    /github\.com\/phoenixweiss\/zaumnik\/issues\/new\?/,
  )
  await expect(issue).toHaveAttribute(
    'href',
    /title=%5B%D0%A1%D0%BB%D0%BE%D0%B2%D0%BE%5D/,
  )

  await expect(
    missingWord.getByRole('link', { name: /Добавить слово в YAML/ }),
  ).toHaveAttribute('href', /edit\/dev\/src\/data\/words\/%D0%BF\.yaml$/)

  const email = missingWord.getByRole('link', { name: /Написать автору/ })
  await expect(email).toHaveAttribute('href', /^mailto:phoenixweiss@ya\.ru\?/)
  await expect(email).toHaveAttribute(
    'href',
    /subject=%5B%D0%97%D0%B0%D1%83%D0%BC%D0%BD%D0%B8%D0%BA%D1%8A%5D/,
  )
})

test('объясняет, как создать YAML для ещё не представленной буквы', async ({
  page,
}) => {
  await page.goto('./#/word/юстировка')

  const missingWord = page.locator('.missing-word')
  const yaml = missingWord.getByRole('link', {
    name: /Создать YAML для буквы «Ю»/,
  })

  await expect(yaml).toBeVisible()
  await expect(yaml).toHaveAttribute(
    'href',
    /blob\/dev\/docs\/data-format\.md#.*$/,
  )
  await expect(yaml).toContainText('Команда word:add создаст его локально')
})

test('предлагает добавить слово из пустой поисковой выдачи', async ({
  page,
}) => {
  await page.goto('./')

  const search = page.getByRole('searchbox')
  await search.fill('Прокрастинация')

  const emptyState = page.locator('.empty-state')
  const propose = emptyState.getByRole('button', {
    name: 'Предложить добавить «Прокрастинация»',
  })
  await expect(propose).toBeVisible()

  await propose.click()
  await expect(page).toHaveURL(
    /#\/word\/%D0%BF%D1%80%D0%BE%D0%BA%D1%80%D0%B0%D1%81%D1%82%D0%B8%D0%BD%D0%B0%D1%86%D0%B8%D1%8F$/,
  )
  await expect(page.locator('.missing-word')).toBeVisible()
})

test('предлагает близкое слово при опечатке', async ({ page }) => {
  await page.goto('./')

  const search = page.getByRole('searchbox')
  await search.fill('деморкация')
  await search.press('Enter')

  const suggestions = page.locator('.word-list-panel')
  const demarcation = suggestions.locator('.word-row').first()

  await expect(suggestions.getByText('Возможно, вы искали')).toBeVisible()
  await expect(suggestions.getByRole('heading')).toHaveText('1 слово')
  await expect(demarcation).toBeVisible()
  await expect(demarcation).toContainText('Демарка')
  await expect(page.locator('.missing-word')).toHaveCount(0)
  await demarcation.click()

  await expect(page).toHaveURL(
    /#\/word\/%D0%B4%D0%B5%D0%BC%D0%B0%D1%80%D0%BA%D0%B0%D1%86%D0%B8%D1%8F$/,
  )
  await expect(page.locator('.word-detail').getByRole('heading')).toHaveText(
    'Демаркация',
  )
})

test('открывает предложение слова по Enter из поиска', async ({ page }) => {
  await page.goto('./')

  const search = page.getByRole('searchbox')
  await search.fill('Прокрастинация')
  await search.press('Enter')

  await expect(page).toHaveURL(
    /#\/word\/%D0%BF%D1%80%D0%BE%D0%BA%D1%80%D0%B0%D1%81%D1%82%D0%B8%D0%BD%D0%B0%D1%86%D0%B8%D1%8F$/,
  )
  await expect(page.locator('.missing-word')).toBeVisible()
})

test('считает запрос из одной буквы фильтром по алфавиту', async ({ page }) => {
  await page.goto('./')
  const search = page.getByRole('searchbox')
  await search.fill('а')
  await search.blur()

  const list = page.locator('.word-list-panel')
  const rows = list.locator('.word-row')
  const showMore = list.getByRole('button', { name: 'Показать ещё' })

  await expect(list.getByRole('heading')).toHaveText('41 слово')
  await expect(rows).toHaveCount(10)
  await expect(rows.first()).toContainText(/^А/)
  await showMore.click()
  await expect(rows).toHaveCount(20)
  await showMore.click()
  await expect(rows).toHaveCount(30)
  await showMore.click()
  await expect(rows).toHaveCount(40)
  await expect(showMore).toHaveText('Показать ещё 1')
  await showMore.click()
  await expect(rows).toHaveCount(41)
  await expect(showMore).toHaveCount(0)
})

test('показывает прямой твёрдый знак и подпись только при наведении', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto('./')

  const accent = page.locator('.hero-accent')
  const caption = page.getByRole('tooltip')
  const glyph = accent.locator('> span')
  await expect(glyph).toHaveText('Ъ')
  await expect(glyph).toHaveCSS('font-style', 'italic')
  await expect(glyph).toHaveCSS('font-weight', '800')
  await expect(accent).toHaveCSS('transform', 'none')
  await expect(caption).toBeHidden()
  await accent.hover()
  await expect(caption).toBeVisible()
})

test('оставляет только общее число слов и не показывает блок метрик', async ({
  page,
}) => {
  await page.goto('./')

  await expect(
    page.getByRole('button', { name: 'Показать все слова коллекции' }),
  ).toContainText('292 слова в коллекции')
  await expect(
    page.getByRole('button', { name: 'Показать все слова коллекции' }),
  ).toContainText('Показать все')
  await expect(page.locator('.dictionary-summary')).toHaveCount(0)
  await expect(page.locator('.word-list-panel, .word-detail')).toHaveCount(0)
})

test('открывает весь словарь и подгружает слова по двадцать', async ({
  page,
}) => {
  await page.goto('./')

  await page
    .getByRole('button', { name: 'Показать все слова коллекции' })
    .click()

  await expect(page).toHaveURL(/#\/words$/)
  const list = page.locator('.word-list-panel')
  const rows = list.locator('.word-row')
  await expect(list.getByText('Весь словарь', { exact: true })).toBeVisible()
  await expect(list.getByRole('heading')).toHaveText('292 слова')
  await expect(rows).toHaveCount(20)

  await list.getByRole('button', { name: 'Показать ещё 20' }).click()
  await expect(rows).toHaveCount(40)
})

test('не включает hover строк словаря на сенсорном экране', async ({
  browser,
}, testInfo) => {
  const context = await browser.newContext({
    baseURL: testInfo.project.use.baseURL,
    hasTouch: true,
    viewport: { width: 390, height: 844 },
  })
  const page = await context.newPage()
  await page.goto('./#/words')

  const firstRow = page.locator('.word-row').first()
  await expect(firstRow).toBeVisible()
  await firstRow.hover()
  await expect(firstRow).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')

  await context.close()
})

test('кнопка поиска открывает те же результаты, что и Enter', async ({
  page,
}) => {
  await page.goto('./')

  await page.getByRole('searchbox').fill('аберрация')
  await page.getByRole('button', { name: 'Найти' }).click()

  const list = page.locator('.word-list-panel')
  await expect(list).toBeVisible()
  await expect(list.locator('.word-row')).toHaveCount(1)
  await expect(list).toContainText('Аберрация')
  await expect(page.locator('.dictionary-summary')).toHaveCount(0)
  await expect(page.locator('.word-detail')).toHaveCount(0)
})

test('освобождает подсказку поиска и центрирует алфавит на мобильном', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('./')

  const searchStyles = await page.locator('.search-field').evaluate((field) => {
    const input = field.querySelector('input')
    const icon = field.querySelector('.search-icon')

    return {
      iconDisplay: getComputedStyle(icon).display,
      inputPaddingLeft: getComputedStyle(input).paddingLeft,
      inputPaddingRight: getComputedStyle(input).paddingRight,
      placeholderFontSize: getComputedStyle(input, '::placeholder').fontSize,
    }
  })

  expect(searchStyles).toEqual({
    iconDisplay: 'none',
    inputPaddingLeft: '16px',
    inputPaddingRight: '84px',
    placeholderFontSize: '16px',
  })

  await page.getByRole('searchbox').fill('амбивалентный')
  await expect(page.getByRole('searchbox')).toHaveCSS('padding-right', '116px')

  const letterBoxes = await page
    .locator('.letter-button')
    .evaluateAll((items) =>
      items.map((item) => {
        const box = item.getBoundingClientRect()
        return {
          top: Math.round(box.top),
          left: box.left,
          right: box.right,
          width: box.width,
        }
      }),
    )
  const rows = Object.values(
    Object.groupBy(letterBoxes, (box) => String(box.top)),
  )

  expect(rows).toHaveLength(3)
  for (const row of rows) {
    expect(row).toHaveLength(7)
    expect(row[0].width).toBeGreaterThanOrEqual(44)
    expect((row[0].left + row.at(-1).right) / 2).toBeCloseTo(195, 0)
  }
})

test('выстраивает мобильный подвал в центрированную стопку', async ({
  page,
}) => {
  await page.setViewportSize({ width: 492, height: 652 })
  await page.goto('./')

  const footer = page.locator('.site-footer')
  await expect(footer).toContainText(`Заумникъ · версия ${projectVersion}`)
  await expect(footer).toContainText(/Павел Ткачев\s*\(@phoenixweiss\)/)
  await expect(
    footer.getByRole('link', { name: /Павел Ткачев/ }),
  ).toHaveAttribute('href', 'https://phoenixweiss.me')
  await expect(footer.getByLabel('Технологии проекта')).toHaveText(
    /Vue\s*·\s*Vite\s*·\s*Sass/,
  )
  await expect(footer.getByRole('link', { name: 'Sass' })).toHaveAttribute(
    'href',
    'https://sass-lang.com/',
  )
  await expect(footer.getByRole('link', { name: 'GitHub' })).toHaveCount(0)

  const versionBox = await footer.locator('.footer-version').boundingBox()
  const creditBox = await footer.locator('.footer-credit').boundingBox()
  const stackBox = await footer.locator('.footer-stack').boundingBox()
  const center = (box) => box.x + box.width / 2

  expect(versionBox.y).toBeLessThan(creditBox.y)
  expect(creditBox.y).toBeLessThan(stackBox.y)
  expect(center(versionBox)).toBeCloseTo(246, 0)
  expect(center(creditBox)).toBeCloseTo(246, 0)
  expect(center(stackBox)).toBeCloseTo(246, 0)
  expect((await footer.boundingBox()).height).toBeLessThanOrEqual(80)
})

test('укладывает алфавит в две строки на экране ноутбука', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto('./')

  const letterBoxes = await page
    .locator('.letter-button')
    .evaluateAll((items) => items.map((item) => item.getBoundingClientRect()))
  const rows = new Set(letterBoxes.map((box) => Math.round(box.top)))
  const bottom = Math.max(...letterBoxes.map((box) => box.bottom))

  expect(rows.size).toBe(2)
  expect(bottom).toBeLessThanOrEqual(720)
})

test('фиксирует гильош по центру окна и медленно вращает его', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto('./')

  const background = await page.evaluate(() => {
    const styles = getComputedStyle(document.body, '::before')
    return {
      position: styles.position,
      top: styles.top,
      left: styles.left,
      animationName: styles.animationName,
      animationDuration: styles.animationDuration,
    }
  })

  expect(background).toEqual({
    position: 'fixed',
    top: '360px',
    left: '640px',
    animationName: 'guilloche-rotation',
    animationDuration: '180s',
  })
})
