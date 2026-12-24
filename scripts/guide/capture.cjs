/**
 * Screenshots for the user guide.
 *
 * Each section below is one annotated screenshot: the page to open, how to
 * prepare it, and the things to point at. For every callout the element's
 * position on the screenshot is recorded, so annotate.py can draw a numbered
 * arrow to it. The same list (titles, text, callouts) is written to
 * src/lib/guide.json, which the Tutorial page and the Word guide both read -
 * the site and the document cannot drift apart.
 *
 * Run through scripts/guide/build.sh (needs the built site served locally).
 */
const fs = require('fs')
const path = require('path')
const { chromium } = require('playwright-core')

const BASE = process.env.GUIDE_BASE || 'http://localhost:4873'
const RAW = process.env.GUIDE_RAW
const SCALE = 2
const W = 1400

// side: where the numbered badge sits relative to the element it points at
const SECTIONS = [
  {
    id: 'home', title: 'Home page', url: '/', height: 1040,
    intro: 'The home page is the starting point: search the whole database, see how much it holds, and jump straight to a trait.',
    callouts: [
      { find: (p) => p.locator('header nav').first(), side: 'bottom', label: 'Menu', text: 'Every part of the database is one click away: Statistics, Map, Data, Search, Hotspots, Linkage maps, Publications, News and this Tutorial.' },
      { find: (p) => p.getByPlaceholder(/^QTL, trait, marker, gene ID/), side: 'left', label: 'Search box', text: 'Type a QTL name, trait, marker, gene ID, a region such as 6A:580-590 Mb, or an author, and press Search. The examples below run a search in one click.' },
      { find: (p) => p.getByRole('link', { name: 'Browse data' }), side: 'left', label: 'Quick links', text: 'Open the data tables, the Statistics page or the Genome map.' },
      { find: (p) => p.locator('dl').first(), side: 'top', label: 'Live counts', text: 'The number of QTL, MetaQTL, epistatic QTL pairs, multi-trait QTL and species, read from the current data. Click a number to open that table.' },
      { find: (p) => p.getByRole('link', { name: /Abiotic stress/ }).first(), side: 'left', label: 'Browse by trait', text: 'Each tile shows how many QTL the trait has and opens the Search page with that trait already selected.' },
    ],
  },
  {
    id: 'home-chromosome', title: 'Home page: browse by chromosome and news', url: '/', height: 1000,
    prep: async (p) => { await p.getByRole('heading', { name: 'Browse by chromosome' }).scrollIntoViewIfNeeded(); await p.evaluate(() => window.scrollBy(0, -90)) },
    intro: 'Further down the home page you can pick a chromosome, read what has changed recently and copy the citation.',
    callouts: [
      { find: (p) => p.locator('svg[aria-label^="Miniature wheat karyotype"]'), side: 'top', label: 'Chromosome picker', text: 'The 21 chromosomes drawn at their relative lengths and coloured by subgenomes. Click one to list all of its QTL.' },
      { find: (p) => p.getByRole('heading', { name: 'News' }), side: 'right', label: 'News', text: 'Data releases and new features, most recent first. “All news” opens the full list.' },
    ],
  },
  {
    id: 'search', title: 'Search', url: '/search?trait=Drought%20tolerance&chromosome=2B', height: 1080,
    prep: async (p) => { await p.getByText('QTL records match').waitFor({ timeout: 90000 }); await p.evaluate(() => window.scrollTo(0, 235)) },
    intro: 'Search combines free text with filters. Filters narrow the table as you set them, and the web address changes with them, so a search can be bookmarked or shared.',
    callouts: [
      { find: (p) => p.getByPlaceholder(/^QTL, marker, gene ID/), side: 'top', label: 'Free text', text: 'Matches QTL name, trait, parameter, marker, candidate gene, reference, cross and population. A region (6A:580-590 Mb) or a gene ID finds the QTL whose physical interval covers it (section 4); epistasis or QTL x QTL opens the epistatic pairs.' },
      { find: (p) => p.locator('label', { hasText: 'Trait class' }).locator('select'), side: 'top', label: 'Trait class', text: 'One of the five main traits. Choosing one limits the Trait list to its sub-categories.' },
      { find: (p) => p.locator('label', { hasText: /^Trait/ }).filter({ hasNotText: 'class' }).locator('select').first(), side: 'left', label: 'Trait', text: 'A single trait, such as Drought tolerance or Fungal resistance. Biofortification and Nutrient use efficiency offer a further Sub-trait list.' },
      { find: (p) => p.locator('label', { hasText: 'Chromosome' }).locator('select'), side: 'bottom', label: 'Chromosomes and species', text: 'Limit the results to chosen chromosomes or species.' },
      { find: (p) => p.getByPlaceholder('min'), side: 'bottom', label: 'PVE range', text: 'Keep only QTL whose phenotypic variance explained falls between a minimum and a maximum (in %).' },
      { find: (p) => p.getByText('Has candidate gene'), side: 'right', label: 'Other filters', text: 'Show only QTL with a candidate gene, or only multi-trait (pleiotropic) QTL.' },
      { find: (p) => p.getByText('QTL records match'), side: 'right', label: 'Result count', text: 'How many records match, out of the whole database, and which traits they belong to.' },
      { find: (p) => p.getByRole('button', { name: 'Export CSV' }), side: 'top', label: 'Export CSV', text: 'Downloads exactly the rows that match, with every column, for use in R, Python or Excel.' },
      { find: (p) => p.getByRole('button', { name: 'Reset' }), side: 'left', label: 'Reset', text: 'Clears every filter.' },
    ],
  },
  {
    id: 'search-locus', title: 'Search by region or gene', url: '/search?q=6A%3A580-590%20Mb', height: 980,
    prep: async (p) => { await p.getByText('Overlapping this region').waitFor({ timeout: 90000 }); await p.getByText('Overlapping this region').scrollIntoViewIfNeeded(); await p.evaluate(() => window.scrollBy(0, -330)) },
    intro: 'Type a physical region or a RefSeq gene ID to see everything mapped there: the QTL and MetaQTL whose intervals overlap, the genes in the region, any hotspot, and links to synteny in PGDD 2.0.',
    callouts: [
      { find: (p) => p.getByPlaceholder(/^QTL, marker, gene ID/), side: 'top', label: 'Region or gene', text: '6A:580-590, 6A:580-590 Mb, a base-pair range or TraesCS2B02G008900. Only records with a physical position are matched; those given in cM are not.' },
      { find: (p) => p.getByText('Overlapping this region'), side: 'right', label: 'What is there', text: 'How many QTL/MTA and MetaQTL overlap the region (or contain the gene).' },
      { find: (p) => p.getByRole('link', { name: /Ranked genes/ }).first(), side: 'bottom', label: 'Genes in the region', text: 'Ranked genes opens the genes ranked by expression and annotation evidence; the grid button beside it opens their tissue-expression heatmap in place.' },
      { find: (p) => p.getByText(/^In hotspots?:/), side: 'right', label: 'Hotspots', text: 'Hotspots that overlap the region, with the number of independent studies behind each.' },
      { find: (p) => p.getByText('PGDD 2.0:').first(), side: 'right', label: 'PGDD 2.0', text: 'Synteny of bread wheat with durum wheat, T. urartu, einkorn and rice in PGDD 2.0 (Plant Genome Duplication Database), as dot plots or riparian plots. For a gene, its PGDD locus page as well.' },
    ],
  },
  {
    id: 'data', title: 'Data tables', url: '/data', height: 860,
    intro: 'The Data page lists every table in the database. Each opens as a sortable, searchable table that can be exported.',
    callouts: [
      { find: (p) => p.getByRole('link', { name: /^QTL QTL\/MTA/ }), side: 'left', label: 'QTL', text: 'All main effect QTL and marker–trait associations.' },
      { find: (p) => p.getByRole('link', { name: /MetaQTL Consensus/ }), side: 'left', label: 'MetaQTL and epistatic QTL', text: 'Consensus QTL regions across studies, and QTL × QTL interactions.' },
      { find: (p) => p.getByRole('link', { name: /Candidate Genes/ }), side: 'left', label: 'Candidate genes', text: 'Every gene named as a candidate, linked to Ensembl Plants (gene models) or an NCBI search (gene symbols).' },
    ],
  },
  {
    id: 'table', title: 'Working with a table', url: '/data/qtl', height: 900,
    prep: async (p) => { await p.getByRole('button', { name: 'Export CSV' }).waitFor({ timeout: 90000 }); await p.evaluate(() => window.scrollTo(0, 200)) },
    intro: 'Every table works the same way, whether it is QTL, MetaQTL, candidate genes or publications.',
    callouts: [
      { find: (p) => p.getByPlaceholder(/^Filter these rows/), side: 'top', label: 'Filter the table', text: 'Filters the rows as you type. Every word must appear somewhere in the row, so “drought 2B” keeps drought records on chromosome 2B. The filter is kept in the web address.' },
      { find: (p) => p.getByRole('button', { name: 'Columns' }), side: 'top', label: 'Columns and link', text: 'Columns hides or shows columns (remembered in your browser); Link copies a link to this exact view.' },
      { find: (p) => p.locator('.badge', { hasText: 'rows' }), side: 'top', label: 'Row count', text: 'The number of rows currently shown.' },
      { find: (p) => p.getByRole('button', { name: 'Export CSV' }), side: 'top', label: 'Export CSV', text: 'Downloads the rows currently shown.' },
      { find: (p) => p.locator('thead th').nth(2), side: 'bottom', label: 'Sort and definitions', text: 'Click a column heading to sort by it; click again to reverse. Hover the small “?” for the definition of the column. The heading stays in view while you scroll.' },
      { find: (p) => p.locator('button[aria-label^="Expression heatmap for"]').first(), side: 'bottom', label: 'Genes in the interval', text: 'For QTL with a physical interval: the number of genes inside opens them ranked by evidence; the grid button opens their tissue-expression heatmap.' },
      { find: (p) => p.locator('tbody tr').first().locator('td').last(), side: 'bottom', label: 'Reference', text: 'Opens the source publication. A dash means the source did not report that value.' },
    ],
  },
  {
    id: 'statistics', title: 'Statistics', url: '/statistics', height: 1060,
    prep: async (p) => { await p.getByText('QTL by trait').first().waitFor({ timeout: 90000 }); await p.evaluate(() => window.scrollTo(0, 250)) },
    intro: 'The Statistics page summarises what the database holds. All numbers are computed from the current data when the page opens.',
    callouts: [
      { find: (p) => p.locator('.card', { hasText: 'QTL / MTA records' }).first(), side: 'top', label: 'Totals', text: 'QTL, MetaQTL, epistatic QTL pairs and source publications.' },
      { find: (p) => p.locator('tr', { hasText: 'Abiotic stress' }).first(), side: 'left', label: 'Main traits', text: 'The five main traits with their totals. The bar length is proportional to the number of QTL.' },
      { find: (p) => p.locator('tr', { hasText: 'Drought tolerance' }).first(), side: 'left', label: 'Sub-categories', text: 'Each sub-category with its count and its share of all records. The rows add up to the total.' },
    ],
  },
  {
    id: 'statistics-charts', title: 'Statistics: charts', url: '/statistics', height: 1080,
    prep: async (p) => { await p.getByRole('heading', { name: 'QTL by chromosome' }).waitFor({ timeout: 90000 }); await p.waitForTimeout(2500); await p.getByRole('heading', { name: 'QTL by chromosome' }).scrollIntoViewIfNeeded(); await p.evaluate(() => window.scrollBy(0, -80)); await p.locator('.js-plotly-plot').first().hover() },
    intro: 'Below the trait table are charts by chromosome and publication year, and summaries of position type, species and literature coverage.',
    callouts: [
      { find: (p) => p.locator('section', { hasText: 'QTL by chromosome' }).locator('.js-plotly-plot'), side: 'left', label: 'QTL by chromosome', text: 'Bars are coloured by subgenomes (A, B, D). Hover a bar to read its exact value.' },
      { find: (p) => p.locator('.modebar').first(), side: 'top', label: 'Save a chart', text: 'Hover a chart and click the camera icon to save it as a high-resolution PNG.' },
      { find: (p) => p.locator('section', { hasText: 'QTL by publication year' }).locator('.js-plotly-plot'), side: 'right', label: 'QTL by publication year', text: 'The year of the study each QTL came from.' },
      { find: (p) => p.getByRole('heading', { name: 'Type of map position' }), side: 'left', label: 'Type of map position', text: 'How many QTL have a physical position, a genetic position only, or none.' },
    ],
  },
  {
    id: 'map-circos', title: 'Genome map: Circos view', url: '/map', height: 1500,
    prep: async (p) => { await p.getByText('Circos genome view').waitFor({ timeout: 120000 }); await p.evaluate(() => window.scrollTo(0, 290)); await p.waitForTimeout(1200) },
    intro: 'The Map page draws QTL and MetaQTL on the wheat genome. The Circos view shows all 21 chromosomes in a circle.',
    callouts: [
      { find: (p) => p.getByText('Show QTLs'), side: 'top', label: 'Layers', text: 'Switch QTL, MetaQTL and epistatic links on or off.' },
      { find: (p) => p.getByRole('button', { name: 'Circos', exact: true }), side: 'top', label: 'Choose the view', text: 'Ideogram and Circos show QTL with a physical position; Linkage (cM) shows QTL mapped only on a genetic map.' },
      { find: (p) => p.getByRole('button', { name: 'PNG' }), side: 'top', label: 'Export', text: 'Save the current view as SVG, PNG or JPEG. PNG and JPEG are saved at print resolution.' },
      { find: (p) => p.getByPlaceholder('Search name, trait, parameter or candidate gene…'), side: 'left', label: 'Search the map', text: 'Shows only the QTL whose name, trait, parameter or candidate gene matches.' },
      { find: (p) => p.getByText('A genome', { exact: true }), side: 'right', label: 'Subgenomes', text: 'Limit the view to the A, B or D subgenome.' },
      { find: (p) => p.getByRole('button', { name: 'Fungal resistance' }).first(), side: 'left', label: 'Highlight traits', text: 'Click one or several traits to show only those. The colours here are the colours used in the plot.' },
      { find: (p) => p.locator('svg').filter({ has: p.locator('text', { hasText: 'WheatQTLdb V3.0' }) }), side: 'left', label: 'The plot', text: 'Outer ring: chromosomes. Next ring: QTL density. Inner rings: one ring per trait for MetaQTL and for QTL. Hover any mark for its details.' },
    ],
  },
  {
    id: 'map-ideogram', title: 'Genome map: Ideogram view', url: '/map', height: 1250,
    prep: async (p) => { await p.getByText('Circos genome view').waitFor({ timeout: 120000 }); await p.getByRole('button', { name: 'Ideogram', exact: true }).click(); await p.waitForTimeout(2500); await p.evaluate(() => window.scrollTo(0, 620)); await p.waitForTimeout(800) },
    intro: 'The Ideogram view lays the chromosomes side by side, each at its true physical length.',
    callouts: [
      { find: (p) => p.locator('svg').filter({ has: p.locator('text', { hasText: '7D' }) }).last(), side: 'left', label: 'Chromosomes', text: 'Height is proportional to physical length; the pinch marks the centromere. The strip beside each chromosome shows QTL density, coloured by the most frequent trait, and the brackets are MetaQTL intervals.' },
    ],
  },
  {
    id: 'map-linkage', title: 'Genome map: Linkage (cM) view', url: '/map', height: 1250,
    prep: async (p) => { await p.getByText('Circos genome view').waitFor({ timeout: 120000 }); await p.getByRole('button', { name: 'Linkage (cM)', exact: true }).click(); await p.waitForTimeout(2500); await p.evaluate(() => window.scrollTo(0, 560)); await p.waitForTimeout(800) },
    intro: 'Many QTL were published with a genetic-map position only. They cannot be placed on the physical views, so they are drawn here on a centimorgan scale.',
    callouts: [
      { find: (p) => p.getByText('placed by genetic position'), side: 'left', label: 'How many are shown', text: 'The number of QTL drawn by their genetic position.' },
      { find: (p) => p.locator('svg[aria-label^="QTL positions on the genetic"]'), side: 'left', label: 'cM scale', text: 'Each strip is a 5 cM window: its length shows how many QTL were reported there and its colour the most frequent trait. Positions are as published, each on its own study’s map.' },
    ],
  },
  {
    id: 'linkage-maps', title: 'Linkage maps', url: '/data/linkage-maps', height: 1180,
    prep: async (p) => { await p.getByText('Viewable (marker order)').waitFor({ timeout: 90000 }); await p.waitForTimeout(1500); await p.evaluate(() => window.scrollTo(0, 250)) },
    intro: 'Genetic maps behind the mapped QTL: the GrainGenes catalogue plus maps whose marker positions can be viewed here.',
    callouts: [
      { find: (p) => p.locator('.card', { hasText: 'Viewable (marker order)' }).first(), side: 'top', label: 'Viewable maps', text: 'How many of the catalogued maps can be drawn with their marker positions.' },
      { find: (p) => p.locator('svg').filter({ has: p.locator('text', { hasText: '7D' }) }).first(), side: 'left', label: 'Map viewer', text: 'One bar per linkage group; shading shows marker density. Click a group to list its markers.' },
      { find: (p) => p.locator('select').first(), side: 'left', label: 'Choose a map', text: 'Maps with marker positions are listed first; the others are catalogue records with a link to GrainGenes.' },
    ],
  },
  {
    id: 'publications', title: 'Publications', url: '/publications', height: 900,
    prep: async (p) => { await p.getByText('With full metadata').waitFor({ timeout: 90000 }); await p.evaluate(() => window.scrollTo(0, 250)) },
    intro: 'Every study behind a record, with its title, authors, journal, year and the number of records it contributed.',
    callouts: [
      { find: (p) => p.locator('.card', { hasText: 'Years covered' }).first(), side: 'top', label: 'Summary', text: 'The number of publications and the years they span.' },
      { find: (p) => p.locator('select').first(), side: 'bottom', label: 'Decade', text: 'Show only the publications of one decade.' },
      { find: (p) => p.locator('tbody tr').first().locator('td').nth(1), side: 'bottom', label: 'Title', text: 'Opens the publication. The Records column shows how many records came from it.' },
    ],
  },
  {
    id: 'candidate-genes', title: 'Candidate genes', url: '/data/candidate-genes', height: 860,
    prep: async (p) => { await p.getByRole('button', { name: 'Export CSV' }).waitFor({ timeout: 90000 }); await p.evaluate(() => window.scrollTo(0, 200)) },
    intro: 'Genes proposed as underlying a QTL, each with the link that suits its identifier.',
    callouts: [
      { find: (p) => p.locator('thead th', { hasText: 'Identifier' }), side: 'top', label: 'Kind of identifier', text: 'Says whether the entry is a gene symbol, an annotation gene model or a functional description.' },
      { find: (p) => p.locator('tbody tr').first().locator('td').last(), side: 'left', label: 'Resources', text: 'Gene symbols open an NCBI search; gene models open in Ensembl Plants; a position opens the genome browser at that location.' },
    ],
  },
  {
    id: 'hotspots', title: 'QTL hotspots', url: '/hotspots', height: 1180,
    prep: async (p) => { await p.getByText('significant 2-Mb windows').waitFor({ timeout: 90000 }); await p.evaluate(() => window.scrollTo(0, 330)) },
    intro: 'Hotspots are regions where more independent studies map QTL than chance would give: candidates for loci that act on several traits or recur across populations and environments.',
    callouts: [
      { find: (p) => p.getByText('significant 2-Mb windows'), side: 'bottom', label: 'Summary', text: 'Number of hotspots per subgenome, the share of the genome they cover and how many studies a 2-Mb window needs to be significant.' },
      { find: (p) => p.locator('svg[aria-label="Hotspots on the 21 wheat chromosomes"]'), side: 'left', label: 'Karyotype', text: 'All 21 chromosomes to scale with hotspots in orange. Click a chromosome to show its profile below.' },
      { find: (p) => p.locator('svg[aria-label^="Studies per 2-Mb window"]'), side: 'top', label: 'Study profile', text: 'Independent studies per 2-Mb window along the chosen chromosome; hover a bar for its counts. The dashed line is the significance threshold.' },
    ],
  },
  {
    id: 'hotspots-table', title: 'QTL hotspots: the table', url: '/hotspots', height: 900,
    prep: async (p) => { await p.locator('tbody tr').first().waitFor({ timeout: 90000 }); await p.locator('table').first().scrollIntoViewIfNeeded(); await p.evaluate(() => window.scrollBy(0, -120)) },
    intro: 'One row per hotspot, strongest first, with what is mapped there and the genes inside.',
    callouts: [
      { find: (p) => p.locator('tbody tr').first().locator('a[href*="/expression"]'), side: 'bottom', label: 'Genes · grain · candidates', text: 'Genes in the hotspot, how many are grain-preferential and how many were proposed as candidate genes. Click to rank them; the grid button opens the heatmap.' },
      { find: (p) => p.locator('thead th', { hasText: 'Studies' }).first(), side: 'top', label: 'Studies', text: 'Independent studies with a QTL in the hotspot; a study counts once, however many records it has there.' },
      { find: (p) => p.locator('thead th', { hasText: 'Main category' }), side: 'top', label: 'Traits', text: 'The leading trait category, all categories and the most frequent traits, each counted once per study.' },
    ],
  },
  {
    id: 'expression', title: 'Gene expression and prioritisation', url: '/expression?region=1B%3A4900000-5200000&label=1BS%20prolamin%20cluster&trait=Quality%20traits', height: 1080,
    prep: async (p) => { await p.locator('button[aria-label^="Expression profile of"]').first().waitFor({ timeout: 90000 }); await p.getByText('One point each for').scrollIntoViewIfNeeded(); await p.evaluate(() => window.scrollBy(0, -260)) },
    intro: 'The genes of a QTL interval, hotspot or region, ranked for follow-up by expression in the tissues where the trait is formed, annotation and reported candidate genes. Expression comes from 209 RNA-seq samples of 32 tissues (cv. Azhurnaya developmental atlas).',
    callouts: [
      { find: (p) => p.getByRole('combobox').filter({ hasText: /traits|tolerance|Yield/ }).first(), side: 'right', label: 'Trait', text: 'The trait decides which tissues count and which annotation words match: grain for quality, root for nutrient uptake, and so on. The tissue boxes can be changed by hand.' },
      { find: (p) => p.locator('tbody tr').first().locator('td').nth(3), side: 'bottom', label: 'Evidence', text: 'One point each: Expr expressed in the trait tissues, Pref preferentially there, Func annotation matches the trait, Cand proposed as a candidate gene in WheatQTLdb.' },
      { find: (p) => p.locator('button[aria-label^="Expression profile of"]').first(), side: 'bottom', label: 'Profile', text: 'The gene in 32 tissues from root to grain, coloured by tissue group. Click it, or the gene ID, for the gene card.' },
      { find: (p) => p.getByRole('button', { name: 'CSV' }).first(), side: 'left', label: 'Download', text: 'The ranked list with every evidence column, as CSV.' },
    ],
  },
  {
    id: 'gene-card', title: 'Gene card and PGDD 2.0', url: '/expression?region=1B%3A4900000-5200000&label=1BS%20prolamin%20cluster&trait=Quality%20traits', height: 1150,
    prep: async (p) => { await p.locator('button[aria-label^="Expression profile of"]').first().click({ timeout: 90000 }); await p.locator('[role=dialog]').getByText('Highest in').waitFor({ timeout: 30000 }) },
    intro: 'Any gene ID or profile strip opens the gene card: annotation, expression in every tissue, and links out, including the gene in PGDD 2.0.',
    callouts: [
      { find: (p) => p.locator('[role=dialog] h3'), side: 'right', label: 'Gene and annotation', text: 'Position on RefSeq v1.0, protein name and InterPro domains (UniProt), and the traits it was proposed for as a candidate gene.' },
      { find: (p) => p.locator('[role=dialog]').getByRole('link', { name: /Ensembl Plants/ }), side: 'left', label: 'Links', text: 'Ensembl Plants, UniProt and NCBI; Neighbouring genes lists the genes within 1 Mb.' },
      { find: (p) => p.locator('[role=dialog]').getByText('PGDD 2.0:'), side: 'left', label: 'PGDD 2.0', text: 'The gene’s locus page in PGDD 2.0 (duplication type, sequences) and synteny of bread wheat with durum, T. urartu, einkorn and rice.' },
      { find: (p) => p.locator('[role=dialog]').getByText('Highest in'), side: 'left', label: 'Expression', text: 'TPM in each of the 32 tissues, grouped root, stem, leaf, spike and grain, with the peak group, tissue specificity (τ) and whether the gene is grain-preferential.' },
    ],
  },
  // Worked example: one trait followed from the literature to a candidate gene.
  // Grain hardness on 5DS is used because the answer is known (the Hardness
  // locus: puroindolines and GSP-1), so a reader can check the tools against it.
  {
    id: 'example-trait', title: 'Worked example 1: find the QTL for a trait', url: '/search?q=hardness&chromosome=5D', height: 1000,
    prep: async (p) => { await p.getByText('QTL records match').waitFor({ timeout: 90000 }); await p.evaluate(() => window.scrollTo(0, 235)) },
    intro: 'Suppose you breed for milling quality and want the genes behind grain hardness. Type hardness in the search box and choose chromosome 5D. The table lists every hardness QTL and MTA on 5D, and the GWAS loci of Gill et al. (2025) and Yang et al. (2020) sit together near 3.6 Mb on the short arm.',
    callouts: [
      { find: (p) => p.getByPlaceholder(/^QTL, marker, gene ID/), side: 'top', label: 'Trait word', text: 'Any word of the trait or parameter: hardness also finds "grain hardness index" and "kernel hardness".' },
      { find: (p) => p.locator('label', { hasText: 'Chromosome' }).locator('select'), side: 'bottom', label: 'Chromosome', text: 'Limit the list to 5D.' },
      { find: (p) => p.getByText('QTL records match'), side: 'right', label: 'Matches', text: 'The records that match. Sort by position to see the cluster near 3.6 Mb; the reference column names the study behind each record.' },
    ],
  },
  {
    id: 'example-region', title: 'Worked example 2: what else maps to the region', url: '/search?q=5D%3A2.6-4.6%20Mb', height: 980,
    prep: async (p) => { await p.getByText('Overlapping this region').waitFor({ timeout: 90000 }); await p.getByText('Overlapping this region').scrollIntoViewIfNeeded(); await p.evaluate(() => window.scrollBy(0, -330)) },
    intro: 'Search the interval itself, 5D:2.6-4.6 Mb (the 3.6 Mb peak with 1 Mb on each side). The summary shows how many QTL and MetaQTL overlap it, for which traits, and whether it falls in a hotspot, so you can tell a locus reported once from one found by several studies.',
    callouts: [
      { find: (p) => p.getByPlaceholder(/^QTL, marker, gene ID/), side: 'top', label: 'Region', text: 'Chromosome, start and end, in Mb or bp.' },
      { find: (p) => p.getByText('Overlapping this region'), side: 'right', label: 'Overlapping records', text: 'QTL/MTA and MetaQTL whose physical intervals overlap the region, with their traits. Dough water absorption and flour brightness map here as well as hardness, as expected of a locus that sets grain texture.' },
      { find: (p) => p.getByRole('link', { name: /Ranked genes/ }).first(), side: 'bottom', label: 'Ranked genes', text: 'Opens the genes of the region ranked for this trait (next step).' },
    ],
  },
  {
    id: 'example-genes', title: 'Worked example 3: rank the genes in the interval', url: '/expression?region=5D%3A2609944-4609944&label=Grain%20hardness%20QTL%2C%205DS&trait=Quality%20traits', height: 1080,
    prep: async (p) => { await p.locator('button[aria-label^="Expression profile of"]').first().waitFor({ timeout: 90000 }); await p.getByText('One point each for').scrollIntoViewIfNeeded(); await p.evaluate(() => window.scrollBy(0, -260)) },
    intro: 'The interval holds 33 high-confidence genes, 28 of them expressed. With the trait set to Quality traits, grain is the trait tissue, and the top-ranked gene is TraesCS5D02G004000, GSP-1 (Grain Softness Protein): expressed in grain (mean 6,962 TPM, under 1 TPM in root, stem, leaf and spike), grain-preferential, and annotated with a grain-texture function. GSP-1 lies in the Hardness locus beside the puroindoline genes, so the ranking has picked the known locus out of 33 genes without being told about it. Puroindoline-a (TraesCS5D02G004100), 20 kb away, scores only 1 because it shows no expression in this atlas: expression evidence ranks genes, it does not rule them out.',
    callouts: [
      { find: (p) => p.getByRole('combobox').filter({ hasText: /traits|tolerance|Yield/ }).first(), side: 'right', label: 'Trait', text: 'Quality traits: grain tissues count and grain-quality annotation words match.' },
      { find: (p) => p.locator('tbody tr').first().locator('td').nth(3), side: 'bottom', label: 'Evidence', text: 'Expr, Pref and Func are lit for GSP-1: a score of 3 of 4.' },
      { find: (p) => p.locator('button[aria-label^="Expression profile of"]').first(), side: 'bottom', label: 'Profile', text: 'The strip is pale everywhere except the five grain tissues.' },
    ],
  },
  {
    id: 'example-card', title: 'Worked example 4: check the candidate gene', url: '/expression?region=5D%3A2609944-4609944&label=Grain%20hardness%20QTL%2C%205DS&trait=Quality%20traits', height: 1150,
    prep: async (p) => { await p.locator('button[aria-label^="Expression profile of"]').first().click({ timeout: 90000 }); await p.locator('[role=dialog]').getByText('Highest in').waitFor({ timeout: 30000 }) },
    intro: 'The gene card confirms the call: expression peaks in the soft-dough kernel (15,762 TPM), and the PGDD 2.0 links show whether the gene is conserved in durum wheat, T. urartu, einkorn and rice. From here, the markers of the source studies and the gene sequence (Ensembl Plants) are the starting point for a KASP assay or for checking allelic variation in your own lines. The ranking suggests genes for follow-up; it does not prove that a gene causes the QTL.',
    callouts: [
      { find: (p) => p.locator('[role=dialog]').getByText('Highest in'), side: 'left', label: 'Grain only', text: 'Peak in grain, high tissue specificity, flagged grain-preferential.' },
      { find: (p) => p.locator('[role=dialog]').getByText('PGDD 2.0:'), side: 'left', label: 'Conservation', text: 'Synteny with related genomes in PGDD 2.0.' },
      { find: (p) => p.locator('[role=dialog]').getByRole('link', { name: /Ensembl Plants/ }), side: 'left', label: 'Sequence', text: 'Gene model and sequence for primer or marker design.' },
    ],
  },
]

;(async () => {
  fs.mkdirSync(RAW, { recursive: true })
  const browser = await chromium.launch({ executablePath: process.env.CHROME })
  const out = []
  for (const [i, s] of SECTIONS.entries()) {
    const page = await browser.newPage({ viewport: { width: W, height: s.height }, deviceScaleFactor: SCALE })
    await page.goto(BASE + s.url, { waitUntil: 'networkidle' })
    await page.waitForTimeout(1500)
    if (s.prep) await s.prep(page)
    await page.waitForTimeout(600)
    const file = `${String(i + 1).padStart(2, '0')}-${s.id}.png`
    const callouts = []
    for (const c of s.callouts) {
      let box = null
      try { box = await c.find(page).first().boundingBox({ timeout: 5000 }) } catch (e) { /* reported below */ }
      const visible = box && box.y + box.height > 0 && box.y < s.height && box.width > 0
      if (!visible) { console.log(`  ! ${s.id}: "${c.label}" not on screen - left out`); continue }
      callouts.push({ n: callouts.length + 1, label: c.label, text: c.text, side: c.side, box })
    }
    await page.screenshot({ path: path.join(RAW, file) })
    await page.close()
    out.push({ id: s.id, title: s.title, intro: s.intro, image: file, width: W * SCALE, height: s.height * SCALE, scale: SCALE, callouts })
    console.log(`${file}  ${callouts.length}/${s.callouts.length} callouts`)
  }
  await browser.close()
  fs.writeFileSync(path.join(RAW, 'sections.json'), JSON.stringify(out, null, 2))
})().catch((e) => { console.error(e); process.exit(1) })
