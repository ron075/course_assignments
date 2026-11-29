"use strict";

const CATEGORY_LABELS = {
  overview: "Overview",
  composition: "Composition",
  hydrophobicity: "Hydrophobicity",
  chemistry: "Chemistry & charge",
  features: "Sequence features",
  cleavage: "Cleavage",
};

const TEST_CATEGORY_LABELS = {
  sequence: "Sequence",
  composition: "Composition",
  properties: "Molecular properties",
  hydrophobicity: "Hydrophobicity",
  charge: "Charge & pH",
  features: "Sequence features",
  antibody: "Antibody",
  structure: "Structure & PDB",
  reporting: "Reporting",
  application: "Application & API",
  connectivity: "Connectivity",
  settings: "Settings",
  validation: "Input validation",
  web: "Web interface",
  testing: "Testing system",
  other: "Other",
};

const EXAMPLE_SEQUENCE =
  "MVLSPADKTNVKAAWGKVGAHAGEYGAEALERMFLSFPTTKTYFPHFDLSHGSAQVKGHGKKVADALTNAVAHVDD" +
  "MPNALSALSDLHAHKLRVDPVNFKLLSHCLLVTLAAHLPAEFTPAVHASLDKFLASVSTVLTSKYR";

const CODON_TABLE = {
  TTT: "F", TTC: "F", TTA: "L", TTG: "L", TCT: "S", TCC: "S", TCA: "S", TCG: "S",
  TAT: "Y", TAC: "Y", TAA: "*", TAG: "*", TGT: "C", TGC: "C", TGA: "*", TGG: "W",
  CTT: "L", CTC: "L", CTA: "L", CTG: "L", CCT: "P", CCC: "P", CCA: "P", CCG: "P",
  CAT: "H", CAC: "H", CAA: "Q", CAG: "Q", CGT: "R", CGC: "R", CGA: "R", CGG: "R",
  ATT: "I", ATC: "I", ATA: "I", ATG: "M", ACT: "T", ACC: "T", ACA: "T", ACG: "T",
  AAT: "N", AAC: "N", AAA: "K", AAG: "K", AGT: "S", AGC: "S", AGA: "R", AGG: "R",
  GTT: "V", GTC: "V", GTA: "V", GTG: "V", GCT: "A", GCC: "A", GCA: "A", GCG: "A",
  GAT: "D", GAC: "D", GAA: "E", GAG: "E", GGT: "G", GGC: "G", GGA: "G", GGG: "G",
};
const THEME_COLOR_KEYS = [
  "page", "surface", "surface-raised", "text", "muted", "border", "accent", "accent-strong",
  "success", "warning", "danger", "hydrophobic", "neutral", "hydrophilic", "negative", "positive",
];

const byId = (id) => document.getElementById(id);
let bridge = null;
let appSettings = null;
let webMode = false;
let currentAnalysis = null;
let visibleCategories = [];
let activeCategory = "overview";
let chargeProfilePh = 7.4;
let selectedChargeResidues = null;
let activeStructureKey = "";
let activeStructureSource = "";
let activeView = "input";
let translatedFrames = {};
let currentCustomColors = null;
let currentCustomBaseTheme = null;
let customThemes = [];
let settingsSnapshot = null;
let previewFrame = null;
let themeRefreshTimer = 0;
let lastThemeWarning = "";
let activeTestGroup = "offline";
let activeTestMode = "offline";
let testState = null;
let testPollTimer = 0;
const IONIZABLE_RESIDUES = ["D", "E", "H", "C", "Y", "K", "R"];
let toastTimer = 0;

function node(tag, className = "", text = "") {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== "") element.textContent = String(text);
  return element;
}

function invoke(method, ...args) {
  if (webMode) {
    return fetch(`/api/${method}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ args }),
    }).then(async (response) => {
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "The request failed.");
      return result;
    });
  }
  return new Promise((resolve, reject) => {
    if (!bridge || typeof bridge[method] !== "function") {
      reject(new Error("The Python application bridge is not ready."));
      return;
    }
    bridge[method](...args, (raw) => {
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error("The application returned an invalid response."));
      }
    });
  });
}

function setStatus(message, kind = "") {
  const status = byId("appStatus");
  status.textContent = message;
  status.className = `status-line${kind ? ` ${kind}` : ""}`;
}

function showToast(message, isError = false) {
  const toast = byId("toast");
  toast.textContent = message;
  toast.classList.toggle("error", isError);
  toast.classList.add("visible");
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toast.classList.remove("visible"), 3300);
}

function applyTheme(mode, effectiveTheme, selectedTheme = mode) {
  byId("themeSelect").value = selectedTheme;
  document.documentElement.dataset.theme = effectiveTheme;
  if (appSettings) {
    document.documentElement.style.fontSize = `${(appSettings.fontSize * 4) / 3}px`;
  }
}

function setBusy(button, busy, text) {
  if (!button.dataset.defaultLabel) button.dataset.defaultLabel = button.textContent.trim();
  button.disabled = busy;
  button.textContent = busy ? text : button.dataset.defaultLabel;
}

function setView(view) {
  activeView = view === "results" && currentAnalysis === null ? "input" : view;
  const onHome = activeView === "home";
  const onInput = activeView === "input";
  const onDna = activeView === "dna";
  const onResults = activeView === "results";
  const onTesting = activeView === "testing";
  byId("windowDragRegion").classList.toggle("testing-topbar", onTesting);
  byId("homeView").hidden = !onHome;
  byId("inputView").hidden = !onInput;
  byId("dnaView").hidden = !onDna;
  byId("resultsView").hidden = !onResults;
  byId("testingView").hidden = !onTesting;
  byId("homeNav").classList.toggle("active", onHome);
  byId("homeNav").toggleAttribute("aria-current", onHome);
  byId("mainNav").classList.toggle("active", onInput);
  byId("mainNav").toggleAttribute("aria-current", onInput);
  byId("dnaNav").classList.toggle("active", onDna);
  byId("dnaNav").toggleAttribute("aria-current", onDna);
  byId("dataNav").classList.toggle("active", onResults);
  byId("dataNav").toggleAttribute("aria-current", onResults);
  byId("testingNav").classList.toggle("active", onTesting);
  byId("testingNav").toggleAttribute("aria-current", onTesting);
  byId("dataNav").disabled = currentAnalysis === null;
  byId("searchControl").hidden = !onResults;
  byId("searchLabel").hidden = !onResults;
  byId("exportButton").disabled = currentAnalysis === null;
  byId("pageTitle").textContent = onTesting
    ? "Testing"
    : onResults
      ? "Analysis data"
      : onDna
        ? "DNA / RNA translation"
        : onInput
          ? "Protein"
          : "Protein Analysis Studio";
  byId("pageEyebrow").textContent = onTesting
    ? "QUALITY & VALIDATION"
    : onResults
      ? "RESULTS WORKSPACE"
      : onDna
        ? "NUCLEOTIDE TRANSLATION"
        : onInput
          ? "PROTEIN WORKSPACE"
          : "WELCOME";
  if (!onResults) {
    byId("globalSearch").value = "";
    byId("searchResults").hidden = true;
    byId("resultsContent").hidden = false;
    byId("categoryTabs").hidden = false;
  }
  if (onTesting) loadTestingState();
}

function getCategories(context) {
  const relevant =
    context === "antibody"
      ? ["overview", "composition", "chemistry", "features", "cleavage"]
      : ["overview", "composition", "hydrophobicity", "chemistry", "features", "cleavage"];
  const enabled = relevant.filter(
    (key) => key === "overview" || appSettings.categories[key] !== false,
  );
  return enabled.length ? enabled : ["overview"];
}

function parameterTooltip(label) {
  const lower = String(label).trim().toLocaleLowerCase();
  const definitions = {
    "theoretical pi": "Predicted pH at which the protein has approximately zero net charge, calculated from ionizable groups.",
    "gravy": "Grand average of hydropathicity: the mean Kyte–Doolittle hydropathy value across the sequence. Positive values indicate more hydrophobic sequences; negative values indicate more hydrophilic sequences.",
    "gravy score": "Grand average of hydropathicity: the mean Kyte–Doolittle hydropathy value across the sequence. Positive values indicate more hydrophobic sequences; negative values indicate more hydrophilic sequences.",
    "aromaticity": "Fraction of residues that are phenylalanine, tryptophan, or tyrosine.",
    "extinction coefficient": "Estimated absorbance coefficient at 280 nm in water, in M⁻¹ cm⁻¹, based on tryptophan, tyrosine, and cystine content.",
    "average residue mass": "Mean mass per amino-acid residue in the protein chain, accounting for water lost when peptide bonds form.",
    "unique residues": "Number of distinct amino-acid residue types present in the sequence.",
    "charge at ph 7": "Estimated total protein charge at pH 7 using Henderson–Hasselbalch ionization of terminal and ionizable side-chain groups.",
    "instability index": "Sequence-based estimate of in-vitro protein stability. Values below 40 are classified as stable; values above 40 as unstable.",
    "aliphatic index": "Relative volume contribution of alanine, valine, isoleucine, and leucine side chains; often used as an indicator of thermostability.",
    "shannon entropy (standard residues)": "Sequence diversity in bits per residue, calculated from the frequencies of the 20 standard amino acids.",
    "positive residues (k/r/h)": "Count of lysine, arginine, and histidine residues; this is a residue count, not the pH-dependent net charge.",
    "negative residues (d/e)": "Count of aspartic acid and glutamic acid residues; this is a residue count, not the pH-dependent net charge.",
    "basic residues": "Percentage of sequence residues that are lysine, arginine, or histidine.",
    "acidic residues": "Percentage of sequence residues that are aspartic acid or glutamic acid.",
    "cysteines": "Number of cysteine residues in the sequence.",
    "potential disulfide pairs (upper bound)": "Maximum possible number of cysteine pairs, assuming every cysteine can form a disulfide bond.",
    "all cysteine pairs form cystines": "Extinction estimate assumes cysteine residues pair into disulfide-bonded cystines.",
    "all cysteines are reduced": "Extinction estimate assumes cysteine residues are unpaired and reduced.",
    "absorbance": "Estimated absorbance of a 0.1% (1 g/L) protein solution in a 1 cm path-length cuvette.",
    "estimated half-life": "Estimated time for half of the protein to be degraded under the listed organism or assay conditions, based on the N-end rule.",
    "n-linked glycosylation sequons (n-x-s/t, x ≠ p; 1-based start)": "Potential N-linked glycosylation motif N-X-S/T, where X is any residue except proline. Positions are 1-based motif starts; a motif does not prove glycosylation.",
    "transmembrane-like hydrophobic regions (19 aa, heuristic)": "Heuristic regions with a 19-residue Kyte–Doolittle hydrophobicity-window mean of at least 1.6; this is not a validated membrane-topology prediction.",
    "serine/threonine-rich regions (10 aa, ≥ 50%; heuristic)": "Heuristic 10-residue windows containing at least 50% serine or threonine.",
    "low-complexity regions (12 aa, ≥ 60% one residue; heuristic)": "Heuristic 12-residue windows where one amino-acid type makes up at least 60% of the window.",
    "potential phosphorylation residues (s/t/y; not kinase-specific)": "Serine, threonine, and tyrosine positions that could be phosphorylation sites; no kinase specificity or experimental evidence is implied.",
    "n-terminal signal-peptide cleavage candidates (heuristic -3/-1 rule)": "Candidate signal-peptide cut positions from a simple small-residue −3/−1 motif heuristic; not a validated cleavage prediction.",
    "hydrophobic": "Residues with Kyte–Doolittle side-chain hydropathy values ≥ 1.",
    "hydrophilic": "Residues with Kyte–Doolittle side-chain hydropathy values ≤ −1.",
    "neutral": "For hydrophobicity grouping, residues with Kyte–Doolittle side-chain values between −1 and 1; in charge grouping, this label denotes the mostly neutral group at the selected native pH.",
    "mostly positive": "Grouped by basic side-chain character at native pH; primarily lysine and arginine.",
    "mostly negative": "Grouped by acidic side-chain character at native pH; primarily aspartic acid and glutamic acid.",
    "mostly neutral": "Side chains with no substantial positive or negative charge at the app's native reference pH.",
    "residue charge profile": "Estimated ionization charge of each ionizable amino-acid side chain at the selected pH. N- and C-terminal groups are described separately above.",
    "hydrophobicity by residue": "Kyte–Doolittle hydropathy value at each sequence position. Larger positive values indicate more hydrophobic character.",
    "hydrophobicity profile": "Moving-window mean of Kyte–Doolittle residue hydropathy scores; positive values indicate more hydrophobic sequence regions.",
    "amino-acid hydrophobicity groups": "Residues grouped by Kyte–Doolittle side-chain value: hydrophobic ≥ 1, hydrophilic ≤ −1, neutral otherwise.",
    "residue charge groups at native ph": "Residue side chains grouped by their predominant charge category at native pH; this is separate from the pH-dependent residue profile.",
    "atomic composition": "Estimated element counts for a neutral polypeptide chain, including terminal water; ambiguous amino acids prevent an exact formula.",
    "cleavage-site candidates": "Possible sequence cut sites from simplified enzyme rules; candidates are not evidence that cleavage occurs biologically.",
    "sequence feature matches": "Sequence motifs and heuristic regions; matches alone do not establish that a feature occurs experimentally.",
    "signal peptide (heuristic)": "Candidate signal-peptide cleavage positions from a simple −3/−1 rule; heuristic only.",
    "atomic formula": "Estimated elemental formula of the neutral polypeptide, including terminal water.",
    "trypsin": "Predicted cut after lysine (K) or arginine (R), except when the next residue is proline (P).",
    "chymotrypsin": "Predicted cut after phenylalanine (F), tryptophan (W), or tyrosine (Y), except before proline (P).",
    "lys-c": "Predicted cut after lysine (K), except before proline (P).",
    "glu-c": "Predicted cut after glutamic acid (E), except before proline (P).",
    "arg-c": "Predicted cut after arginine (R), except before proline (P).",
    "asp-n": "Predicted cut before aspartic acid (D), excluding the N-terminal position.",
    "cnbr": "Predicted cyanogen bromide cut after methionine (M).",
  };
  if (definitions[lower]) return definitions[lower];
  if (lower.startsWith("hydrophobic windows")) {
    return "Heuristic sequence regions whose moving-window Kyte–Doolittle mean reaches the threshold shown in the label.";
  }
  if (lower.startsWith("trypsin cleavage positions")) {
    return definitions.trypsin;
  }
  if (lower.startsWith("cysteine positions")) {
    return "1-based positions of cysteine residues, which may form disulfide bonds.";
  }
  if (lower.startsWith("n-linked glycosylation")) {
    return definitions["n-linked glycosylation sequons (n-x-s/t, x ≠ p; 1-based start)"];
  }
  if (lower === "extinction coefficients") {
    return "Estimated absorbance coefficients at 280 nm in water, based on aromatic residues and whether cysteines form disulfide bonds.";
  }
  if (lower === "sequence stability estimates") {
    return "Sequence-based stability indicators; these estimates do not replace experimental stability measurements.";
  }
  if (/^(carbon|hydrogen|nitrogen|oxygen|sulfur)$/.test(lower)) {
    return "Element count in the estimated neutral polypeptide formula, including terminal water.";
  }
  return "";
}

function addParameterTooltip(element, label) {
  const explanation = parameterTooltip(label);
  if (explanation) element.title = explanation;
  return element;
}

function createTable(headers, rows, numericColumns = [], category = activeCategory, targetPrefix = "row") {
  const wrap = node("div", "table-wrap");
  const table = node("table", "data-table");
  const thead = node("thead");
  const headerRow = node("tr");
  headers.forEach((header, index) => {
    const th = node("th", numericColumns.includes(index) ? "numeric" : "", header);
    addParameterTooltip(th, header);
    headerRow.append(th);
  });
  thead.append(headerRow);
  const tbody = node("tbody");
  rows.forEach((row, index) => {
    const tr = node("tr");
    tr.id = `search-target-${category}-${targetPrefix}-${index}`;
    tr.tabIndex = -1;
    row.forEach((value, index) => {
      const td = node("td", numericColumns.includes(index) ? "numeric" : "", value);
      if (index === 0) addParameterTooltip(td, value);
      tr.append(td);
    });
    tbody.append(tr);
  });
  table.append(thead, tbody);
  wrap.append(table);
  return wrap;
}

function referenceHeading(title, reference, tagName = "h3") {
  const heading = node(tagName);
  addParameterTooltip(heading, title);
  if (appSettings?.enableReferenceLinks && reference) {
    const link = node("a", "reference-link", title);
    addParameterTooltip(link, title);
    link.href = "#";
    link.dataset.reference = reference;
    heading.append(link);
  } else {
    heading.textContent = title;
  }
  return heading;
}

function block(title, description = "", reference = "") {
  const section = node("section", "panel-block");
  if (title) section.append(referenceHeading(title, reference));
  if (description) section.append(node("p", "muted-copy", description));
  return section;
}

function renderOverview(data) {
  const panel = node("div", "category-panel");
  const heading = node("div", "panel-heading");
  const titleBlock = node("div");
  titleBlock.append(referenceHeading("At a glance", "protparam"));
  titleBlock.append(
    node("p", "", "Sequence-derived measurements and summary properties."),
  );
  heading.append(titleBlock);
  panel.append(heading);

  const grid = node("div", "metric-grid");
  const accents = ["#6ea9ff", "#59d9c4", "#bc9aff", "#ffc36f", "#ff8ba5", "#76d99b"];
  data.cards.forEach(([label, value], index) => {
    const card = node("article", "metric-card");
    card.style.setProperty("--metric-accent", accents[index % accents.length]);
    card.append(addParameterTooltip(node("div", "metric-label", label), label));
    card.append(node("div", "metric-value", value));
    grid.append(card);
  });
  panel.append(grid);
  const summary = block("Sequence metrics");
  summary.append(createTable(["Metric", "Value"], data.overview, [], "overview", "summary"));
  panel.append(summary);
  const metrics = data.metrics;
  if (data.context === "antibody") {
    const assembly = block(
      "Antibody assembly",
      data.summary,
      "",
    );
    assembly.append(createTable(
      ["Component", "Copies", "Total residues", "Total molecular weight"],
      data.rows,
      [1, 2, 3],
      "overview",
      "assembly",
    ));
    panel.append(assembly);
  }
  const extinction = block(
    "Extinction coefficients",
    "At 280 nm in water · M⁻¹ cm⁻¹. Absorbance is for 0.1% (1 g/L) protein.",
    "",
  );
  const absorbance = (value) => (Number(value) / Number(data.molecularWeight)).toFixed(3);
  extinction.append(createTable(
    ["Assumption", "Extinction coefficient", "Absorbance"],
    [
      [
        "All cysteine pairs form cystines",
        Number(metrics.extinction_coefficient_oxidized).toLocaleString(),
        absorbance(metrics.extinction_coefficient_oxidized),
      ],
      [
        "All cysteines are reduced",
        Number(metrics.extinction_coefficient_reduced).toLocaleString(),
        absorbance(metrics.extinction_coefficient_reduced),
      ],
    ],
    [1, 2],
    "overview",
    "extinction",
  ));
  panel.append(extinction);

  const firstResidue = data.sequence[0];
  const firstItem = data.composition.find((item) => item.residue === firstResidue);
  const firstAbbreviation = firstItem?.abbreviation
    ? `${firstItem.abbreviation[0]}${firstItem.abbreviation.slice(1).toLowerCase()}`
    : firstResidue;
  const halfLife = block(
    "Estimated half-life",
    data.context === "antibody"
      ? "N-end rule estimates apply to each chain separately and do not predict the half-life of the assembled antibody."
      : data.analysisChains?.length > 1
        ? "This N-end rule estimate is for the first listed chain only; it does not predict the half-life of the full multi-chain assembly."
        : `The N-terminal residue is ${firstResidue} (${firstAbbreviation}). Estimates assume an unmodified N-terminus and follow the N-end rule.`,
    "n-end-rule",
  );
  halfLife.append(createTable(
    ["Model organism / assay", "Estimated half-life"],
    data.context === "antibody"
      ? data.antibodyComponents.map((component) => [
        `${component.label} × ${component.copies}`,
        component.estimatedHalfLife.join(" · "),
      ])
      : [
        ["Mammalian reticulocytes (in vitro)", metrics.estimated_half_life[0]],
        ["Yeast (in vivo)", metrics.estimated_half_life[1]],
        ["Escherichia coli (in vivo)", metrics.estimated_half_life[2]],
      ],
    [],
    "overview",
    "half-life",
  ));
  panel.append(halfLife);

  const stability = block(
    "Sequence stability estimates",
    "Instability index below 40 predicts a stable protein; above 40 predicts possible instability.",
    "",
  );
  stability.append(createTable(
    ["Metric", "Estimate"],
    [
      [
        "Instability index",
        metrics.instability_index === null
          ? "Unavailable for ambiguous residues"
          : `${Number(metrics.instability_index).toFixed(2)} · ${metrics.stability_classification}`,
      ],
      ["Aliphatic index", Number(metrics.aliphatic_index).toFixed(2)],
    ],
    [],
    "overview",
    "stability",
  ));
  panel.append(stability);

  const sequence = block("Analyzed sequence");
  const sequenceCode = node("pre", "sequence-display", data.sequence);
  sequence.append(sequenceCode);
  panel.append(sequence);
  return panel;
}

function renderComposition(data) {
  const panel = node("div", "category-panel");
  const heading = node("div", "panel-heading");
  const titleBlock = node("div");
  titleBlock.append(referenceHeading("Amino-acid composition", "amino-acids"));
  titleBlock.append(node("p", "", "Residue counts and percentages in the analyzed sequence."));
  const sortLabel = node("label", "composition-sort-label", "Sort");
  const sortSelect = node("select", "composition-sort");
  sortSelect.setAttribute("aria-label", "Sort amino-acid composition");
  [
    ["alphabetical", "Alphabetical"],
    ["percentage", "Percentage (high to low)"],
  ].forEach(([value, label]) => {
    const option = node("option", "", label);
    option.value = value;
    sortSelect.append(option);
  });
  sortLabel.append(sortSelect);
  heading.append(titleBlock, sortLabel);
  panel.append(heading);
  function drawComposition(sortOrder) {
    const items = [...data.composition];
    if (sortOrder === "percentage") {
      items.sort((left, right) => right.percent - left.percent || left.fullName.localeCompare(right.fullName));
    } else {
      items.sort((left, right) => left.fullName.localeCompare(right.fullName));
    }
    return renderBarChart(
      items.map((item) => ({
        id: `search-target-composition-residue-${item.residue}`,
        label: item.fullName,
        detail: `${item.abbreviation} / ${item.residue}`,
        count: item.count,
        percent: item.percent,
        color: "var(--accent)",
        tooltip: `${item.fullName} · ${item.abbreviation} / ${item.residue} · ${item.count} (${item.percent.toFixed(2)}%)`,
      })),
      "composition-chart-amino",
    );
  }
  const chartHost = node("div");
  chartHost.append(drawComposition("alphabetical"));
  sortSelect.addEventListener("change", () => {
    chartHost.replaceChildren(drawComposition(sortSelect.value));
  });
  panel.append(chartHost);

  const atomic = block(
    "Atomic composition",
    "Counts are for the neutral polypeptide, including terminal water. Ambiguous residues prevent an exact atomic formula.",
    "protparam",
  );
  const atomCounts = data.metrics.atomic_composition;
  if (atomCounts) {
    atomic.append(createTable(
      ["Element", "Symbol", "Count"],
      ["Carbon", "Hydrogen", "Nitrogen", "Oxygen", "Sulfur"].map((element, index) => {
        const symbol = ["C", "H", "N", "O", "S"][index];
        return [element, symbol, Number(atomCounts[symbol]).toLocaleString()];
      }),
      [2],
      "composition",
      "atomic",
    ));
    const formula = node("p", "composition-formula");
    formula.id = "search-target-composition-formula";
    formula.tabIndex = -1;
    formula.append(node("strong", "", "Formula: "));
    const chemicalFormula = node("span", "chemical-formula");
    const formulaParts = String(data.metrics.formula).match(/[A-Z][a-z]?\d*/g) || [];
    formulaParts.forEach((part) => {
      const match = part.match(/^([A-Z][a-z]?)(\d*)$/);
      if (!match) {
        chemicalFormula.append(document.createTextNode(part));
        return;
      }
      chemicalFormula.append(document.createTextNode(match[1]));
      if (match[2]) {
        const subscript = node("sub", "formula-subscript", match[2]);
        chemicalFormula.append(subscript);
      }
    });
    formula.append(chemicalFormula);
    formula.append(node("span", "", ` · Total number of atoms: ${Number(data.metrics.total_atoms).toLocaleString()}`));
    atomic.append(formula);
  } else {
    atomic.append(node("p", "muted-copy", "Atomic counts and formula are unavailable because the sequence contains ambiguous residues."));
  }
  panel.append(atomic);
  return panel;
}

function renderBarChart(items, chartClass = "") {
  const scroller = node("div", "bar-chart-scroll");
  const chart = node("div", "composition-chart");
  if (chartClass) chart.classList.add(chartClass);
  chart.style.setProperty("--bar-count", String(Math.max(items.length, 1)));
  if (!chartClass) chart.style.minWidth = `${items.length * 54}px`;
  const maxPercent = Math.max(1, ...items.map((item) => item.percent));
  items.forEach((item) => {
    const column = node("article", "bar-column");
    if (item.id) {
      column.id = item.id;
      column.tabIndex = -1;
    }
    const track = node("div", "bar-track");
    const fill = node("div", "bar-fill");
    fill.style.height = `${Math.max(2, (item.percent / maxPercent) * 100)}%`;
    fill.style.setProperty("--bar-color", item.color || "var(--accent)");
    fill.title = item.tooltip || `${item.label}: ${item.count} (${item.percent.toFixed(2)}%)`;
    track.append(fill);
    const label = addParameterTooltip(node("strong", "bar-label", item.label), item.label);
    column.append(
      track,
      label,
      renderBarDetails(item),
      node("span", "bar-count", `${item.count} residues`),
      node("span", "bar-percent", `${item.percent.toFixed(2)}%`),
    );
    chart.append(column);
  });
  scroller.append(chart);
  return scroller;
}

function renderBarDetails(item) {
  const details = node("span", "bar-detail");
  if (item.residueDetails?.length) {
    item.residueDetails.forEach((residue, index) => {
      if (index) details.append(document.createTextNode(" "));
      const letter = node("span", "residue-letter", residue.residue);
      letter.title = `${residue.fullName} (${residue.abbreviation})`;
      letter.setAttribute("aria-label", letter.title);
      details.append(letter);
    });
  } else {
    details.textContent = item.detail || "";
  }
  return details;
}

function attachChartTooltip(svg, card, pointCount, getText, pointXPositions = null) {
  const tooltip = node("div", "chart-tooltip");
  tooltip.hidden = true;
  card.append(tooltip);
  svg.addEventListener("pointermove", (event) => {
    const bounds = svg.getBoundingClientRect();
    const scale = Math.min(bounds.width / 800, bounds.height / 310);
    const horizontalInset = (bounds.width - 800 * scale) / 2;
    const plotLeft = bounds.left + horizontalInset + 66 * scale;
    const plotRight = bounds.left + horizontalInset + 780 * scale;
    if (event.clientX < plotLeft || event.clientX > plotRight) {
      tooltip.hidden = true;
      return;
    }
    const count = typeof pointCount === "function" ? pointCount() : pointCount;
    if (!count) {
      tooltip.hidden = true;
      return;
    }
    let index;
    if (pointXPositions) {
      const positions = typeof pointXPositions === "function"
        ? pointXPositions()
        : pointXPositions;
      const chartX = 66 + ((event.clientX - plotLeft) / (plotRight - plotLeft)) * (780 - 66);
      index = positions.reduce(
        (nearest, x, candidate) =>
          Math.abs(x - chartX) < Math.abs(positions[nearest] - chartX)
            ? candidate
            : nearest,
        0,
      );
    } else {
      const fraction = (event.clientX - plotLeft) / (plotRight - plotLeft);
      index = Math.min(count - 1, Math.max(0, Math.round(fraction * (count - 1))));
    }
    tooltip.textContent = getText(index);
    tooltip.hidden = false;
    const cardBounds = card.getBoundingClientRect();
    tooltip.style.left = `${Math.max(8, Math.min(
      event.clientX - cardBounds.left + 12,
      cardBounds.width - tooltip.offsetWidth - 8,
    ))}px`;
    tooltip.style.top = `${Math.max(8, event.clientY - cardBounds.top - tooltip.offsetHeight - 12)}px`;
  });
  svg.addEventListener("pointerleave", () => {
    tooltip.hidden = true;
  });
}

function hydrophobicityGroup(value) {
  if (value >= 1) return "hydrophobic";
  if (value <= -1) return "hydrophilic";
  return "neutral";
}

function groupComposition(composition, category) {
  const definitions = category === "hydrophobicity"
    ? [
      ["hydrophobic", "Hydrophobic", "var(--hydrophobic)"],
      ["neutral", "Neutral", "var(--neutral)"],
      ["hydrophilic", "Hydrophilic", "var(--hydrophilic)"],
    ]
    : [
      ["neutral", "Mostly neutral", "var(--neutral)"],
      ["negative", "Mostly negative", "var(--negative)"],
      ["positive", "Mostly positive", "var(--positive)"],
    ];
  return definitions.map(([group, label, color]) => {
    const residues = composition.filter((item) => {
      if (category === "hydrophobicity") {
        return hydrophobicityGroup(Number(item.hydrophobicityValue)) === group;
      }
      if (group === "positive") return ["K", "R"].includes(item.residue);
      if (group === "negative") return ["D", "E"].includes(item.residue);
      return !["K", "R", "D", "E"].includes(item.residue);
    });
    const count = residues.reduce((total, item) => total + item.count, 0);
    const total = composition.reduce((sum, item) => sum + item.count, 0);
    return {
      label,
      residueDetails: residues.map((item) => ({
        residue: item.residue,
        fullName: item.fullName,
        abbreviation: item.abbreviation,
      })),
      count,
      percent: total ? (count / total) * 100 : 0,
      color,
      tooltip: `${label} · ${count} residues (${total ? ((count / total) * 100).toFixed(2) : "0.00"}%)`,
    };
  });
}

function renderLineChart(points, title, targetId, axisLabel, reference = "") {
  const card = node("div", "chart-card");
  if (targetId) {
    card.id = targetId;
    card.tabIndex = -1;
  }
  card.append(referenceHeading(title, reference));
  if (!points || !points.length) {
    card.append(node("div", "empty-state", "Not enough sequence to draw this profile."));
    return card;
  }
  const controls = node("div", "chart-controls");
  const resetButton = node("button", "button button-quiet", "Reset zoom");
  resetButton.type = "button";
  resetButton.disabled = true;
  controls.append(resetButton, node("span", "zoom-hint", "Drag across the graph to zoom in"));
  card.append(controls);
  const svgNs = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(svgNs, "svg");
  svg.setAttribute("viewBox", "0 0 800 310");
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", title);
  svg.classList.add("chart-svg", "is-zoomable");
  const left = 66;
  const right = 780;
  const top = 22;
  const bottom = 258;
  card.append(svg);
  const tooltip = node("div", "chart-tooltip");
  tooltip.hidden = true;
  card.append(tooltip);
  let startIndex = 0;
  let endIndex = points.length - 1;
  let dragStart = null;
  let selection = null;

  function localX(event) {
    const bounds = svg.getBoundingClientRect();
    const scale = Math.min(bounds.width / 800, bounds.height / 310);
    const inset = (bounds.width - 800 * scale) / 2;
    return (event.clientX - bounds.left - inset) / scale;
  }

  function appendText(x, y, text, anchor) {
    const label = document.createElementNS(svgNs, "text");
    label.setAttribute("x", String(x));
    label.setAttribute("y", String(y));
    label.setAttribute("text-anchor", anchor);
    label.classList.add("chart-axis-label");
    label.textContent = String(text);
    svg.append(label);
  }

  function draw() {
    svg.replaceChildren();
    const visible = points.slice(startIndex, endIndex + 1);
    const values = visible.map((point) => Number(point.value));
    const min = Math.min(...values, 0);
    const max = Math.max(...values, 0);
    const range = Math.max(max - min, 0.1);
    for (let index = 0; index <= 4; index += 1) {
      const ratio = index / 4;
      const y = top + (bottom - top) * ratio;
      const line = document.createElementNS(svgNs, "line");
      line.setAttribute("x1", String(left));
      line.setAttribute("x2", String(right));
      line.setAttribute("y1", String(y));
      line.setAttribute("y2", String(y));
      line.classList.add("chart-gridline");
      svg.append(line);
      appendText(left - 9, y + 4, (max - range * ratio).toFixed(1), "end");
    }
    const coordinates = visible.map((point, index) => [
      visible.length === 1 ? (left + right) / 2 : left + (index / (visible.length - 1)) * (right - left),
      bottom - ((Number(point.value) - min) / range) * (bottom - top),
    ]);
    let pathData = "";
    coordinates.forEach(([x, y], index) => {
      const originalIndex = startIndex + index;
      const startsChain = index === 0
        || points[originalIndex].chain !== points[originalIndex - 1].chain;
      pathData += `${startsChain ? "M" : "L"} ${x.toFixed(2)} ${y.toFixed(2)} `;
    });
    const path = document.createElementNS(svgNs, "path");
    path.setAttribute("d", pathData.trim());
    path.classList.add("chart-line");
    svg.append(path);
    appendText(left, 278, visible[0].position, "start");
    appendText(right, 278, visible.at(-1).position, "end");
    appendText((left + right) / 2, 302, axisLabel, "middle");
    selection = document.createElementNS(svgNs, "rect");
    selection.classList.add("chart-selection");
    selection.setAttribute("y", String(top));
    selection.setAttribute("height", String(bottom - top));
    selection.setAttribute("visibility", "hidden");
    svg.append(selection);
    resetButton.disabled = startIndex === 0 && endIndex === points.length - 1;
  }

  svg.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || points.length < 3) return;
    const x = localX(event);
    if (x < left || x > right) return;
    dragStart = Math.max(left, Math.min(right, x));
    svg.setPointerCapture(event.pointerId);
    tooltip.hidden = true;
  });
  svg.addEventListener("pointermove", (event) => {
    const rawX = localX(event);
    if (dragStart !== null) {
      const x = Math.max(left, Math.min(right, rawX));
      selection.setAttribute("x", String(Math.min(dragStart, x)));
      selection.setAttribute("width", String(Math.abs(x - dragStart)));
      selection.setAttribute("visibility", "visible");
      return;
    }
    if (rawX < left || rawX > right) {
      tooltip.hidden = true;
      return;
    }
    const x = rawX;
    const index = Math.min(
      endIndex - startIndex,
      Math.max(0, Math.round(((x - left) / (right - left)) * (endIndex - startIndex))),
    );
    tooltip.textContent = points[startIndex + index].tooltip;
    tooltip.hidden = false;
    const cardBounds = card.getBoundingClientRect();
    tooltip.style.left = `${Math.max(8, Math.min(
      event.clientX - cardBounds.left + 12,
      cardBounds.width - tooltip.offsetWidth - 8,
    ))}px`;
    tooltip.style.top = `${Math.max(8, event.clientY - cardBounds.top - tooltip.offsetHeight - 12)}px`;
  });
  svg.addEventListener("pointerup", (event) => {
    if (dragStart === null) return;
    const finish = Math.max(left, Math.min(right, localX(event)));
    const initial = dragStart;
    dragStart = null;
    selection.setAttribute("visibility", "hidden");
    if (Math.abs(finish - initial) < 18) return;
    const pointIndex = (x) => Math.round(
      (x - left) / (right - left) * (endIndex - startIndex),
    ) + startIndex;
    const first = pointIndex(Math.min(initial, finish));
    const last = pointIndex(Math.max(initial, finish));
    if (last - first < 1) return;
    startIndex = first;
    endIndex = last;
    tooltip.hidden = true;
    draw();
  });
  svg.addEventListener("pointercancel", () => {
    dragStart = null;
    if (selection) selection.setAttribute("visibility", "hidden");
  });
  svg.addEventListener("pointerleave", () => {
    if (dragStart === null) tooltip.hidden = true;
  });
  resetButton.addEventListener("click", () => {
    startIndex = 0;
    endIndex = points.length - 1;
    tooltip.hidden = true;
    draw();
  });
  draw();
  return card;
}

function renderHydrophobicity(data) {
  const panel = node("div", "category-panel");
  const section = block(
    "Hydrophobicity profile",
    "Per-residue Kyte–Doolittle values. Drag across the line to zoom; hover for residue details.",
    "hydrophobicity",
  );
  const residueNames = new Map(
    data.composition.map((item) => [
      item.residue,
      { fullName: item.fullName, abbreviation: item.abbreviation },
    ]),
  );
  const chartPoints = data.residueDetails.map((residue) => {
    const names = residueNames.get(residue.residue);
    const point = { ...residue, ...names };
    point.tooltip = `Residue ${point.residueNumber} · Chain ${point.chain} · ${point.fullName || point.residue} (${point.abbreviation || "UNK"}/${point.residue}) · Kyte–Doolittle ${Number(point.value).toFixed(2)}`;
    return point;
  });
  section.append(renderLineChart(
    chartPoints,
    "Hydrophobicity by residue",
    "search-target-hydrophobicity-profile",
    "Sequence position",
    "",
  ));
  const groups = block(
    "Amino-acid hydrophobicity groups",
    "Grouped by Kyte–Doolittle side-chain score: hydrophobic ≥ 1, hydrophilic ≤ −1, neutral otherwise.",
    "hydrophobicity",
  );
  groups.append(renderBarChart(groupComposition(data.composition, "hydrophobicity")));
  panel.append(section, groups);
  return panel;
}

function residueChargeAtPH(residue, ph) {
  let charge = 0;
  if (residue.basicPka !== null && residue.basicPka !== undefined) {
    charge += 1 / (1 + (10 ** (ph - Number(residue.basicPka))));
  }
  if (residue.acidicPka !== null && residue.acidicPka !== undefined) {
    charge -= 1 / (1 + (10 ** (Number(residue.acidicPka) - ph)));
  }
  return charge;
}

function renderChargeChart(data) {
  const card = node("div", "chart-card");
  card.id = "search-target-chemistry-charge-profile";
  card.tabIndex = -1;
  card.append(referenceHeading("Residue charge profile", ""));
  const chargeNote = node(
    "p",
    "muted-copy",
    `${data.context === "antibody" || data.analysisChains?.length > 1 ? "Each polypeptide chain has its own N- and C-terminus. " : "Terminal groups also affect the first and last residues. "}The plotted values show side-chain charge only; terminal groups are not included. N-terminal pKa ${Number(data.chargeModel.nTerminusPka).toFixed(1)}, C-terminal pKa ${Number(data.chargeModel.cTerminusPka).toFixed(1)}.`,
  );
  card.append(chargeNote);
  const filterGroup = node("fieldset", "charge-residue-filters");
  filterGroup.append(node("legend", "", "Show residues"));
  const filterOptions = node("div", "charge-residue-options");
  const sequenceResidues = new Set(data.residueDetails.map((residue) => residue.residue));
  const availableResidues = IONIZABLE_RESIDUES.filter((residue) => sequenceResidues.has(residue));
  if (selectedChargeResidues === null) {
    selectedChargeResidues = new Set(availableResidues);
  } else {
    selectedChargeResidues = new Set(
      availableResidues.filter((residue) => selectedChargeResidues.has(residue)),
    );
  }
  availableResidues.forEach((residue) => {
    const info = data.composition.find((item) => item.residue === residue);
    const label = node("label", "charge-residue-option");
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.value = residue;
    checkbox.checked = selectedChargeResidues.has(residue);
    checkbox.setAttribute(
      "aria-label",
      `Show ${info?.fullName || residue} (${info?.abbreviation || "UNK"})`,
    );
    label.append(
      checkbox,
      node("span", "charge-residue-option-letter", residue),
      node("span", "charge-residue-option-name", info?.fullName || "Unknown residue"),
    );
    filterOptions.append(label);
    checkbox.addEventListener("change", () => {
      if (checkbox.checked) selectedChargeResidues.add(residue);
      else selectedChargeResidues.delete(residue);
      drawProfile();
      if (byId("globalSearch").value) updateSearch(byId("globalSearch").value);
    });
  });
  filterGroup.append(filterOptions);
  card.append(filterGroup);
  const control = node("div", "charge-ph-control");
  const sliderLabel = node("label", "", "pH");
  sliderLabel.htmlFor = "chargePhSlider";
  const slider = node("input", "charge-ph-slider");
  slider.id = "chargePhSlider";
  slider.type = "range";
  slider.min = "0";
  slider.max = "14";
  slider.step = "0.1";
  slider.value = String(chargeProfilePh);
  slider.setAttribute("aria-label", "pH for residue charge profile");
  slider.title = "pH at which the ionizable side-chain charges are estimated.";
  const valueLabel = node("output", "charge-ph-value", chargeProfilePh.toFixed(1));
  valueLabel.htmlFor = slider.id;
  valueLabel.setAttribute("aria-live", "polite");
  control.append(sliderLabel, slider, valueLabel);
  card.append(control);

  const svgNs = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(svgNs, "svg");
  svg.setAttribute("viewBox", "0 0 800 310");
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", "Residue charge at each sequence position");
  svg.classList.add("chart-svg");
  const left = 66;
  const right = 780;
  const top = 22;
  const bottom = 258;
  const minCharge = -1;
  const maxCharge = 1;
  const zeroY = bottom - ((0 - minCharge) / (maxCharge - minCharge)) * (bottom - top);
  const residues = data.residueDetails.filter((residue) =>
    IONIZABLE_RESIDUES.includes(residue.residue),
  );
  const sequenceLength = data.residueDetails.length;
  const points = [];

  function drawText(x, y, text, anchor) {
    const label = document.createElementNS(svgNs, "text");
    label.setAttribute("x", String(x));
    label.setAttribute("y", String(y));
    label.setAttribute("text-anchor", anchor);
    label.classList.add("chart-axis-label");
    label.textContent = text;
    svg.append(label);
  }

  function drawProfile() {
    svg.replaceChildren();
    points.length = 0;
    const values = residues.flatMap((residue) => {
      if (!selectedChargeResidues.has(residue.residue)) return [];
      const charge = residueChargeAtPH(residue, chargeProfilePh);
      const x = sequenceLength === 1
        ? (left + right) / 2
        : left + ((residue.position - 1) / (sequenceLength - 1)) * (right - left);
      const y = bottom - ((charge - minCharge) / (maxCharge - minCharge)) * (bottom - top);
      points.push({ x, y, charge, residue });
      return [{ x, y, charge, residue }];
    });

    [-1, -0.5, 0, 0.5, 1].forEach((tick) => {
      const y = bottom - ((tick - minCharge) / (maxCharge - minCharge)) * (bottom - top);
      const gridline = document.createElementNS(svgNs, "line");
      gridline.setAttribute("x1", String(left));
      gridline.setAttribute("x2", String(right));
      gridline.setAttribute("y1", String(y));
      gridline.setAttribute("y2", String(y));
      gridline.classList.add(tick === 0 ? "chart-zero-line" : "chart-gridline");
      svg.append(gridline);
      drawText(left - 9, y + 4, tick.toFixed(1), "end");
    });

    values.forEach(({ x, y, charge, residue }) => {
      const chargeClass = charge > 0.01
        ? "positive"
        : charge < -0.01
          ? "negative"
          : "neutral";
      const stem = document.createElementNS(svgNs, "line");
      stem.setAttribute("x1", String(x));
      stem.setAttribute("x2", String(x));
      stem.setAttribute("y1", String(zeroY));
      stem.setAttribute("y2", String(y));
      stem.classList.add("charge-profile-stem", `charge-profile-${chargeClass}`);
      const title = document.createElementNS(svgNs, "title");
      title.textContent = `${residue.fullName} (${residue.abbreviation}) at position ${residue.residueNumber}: charge ${charge.toFixed(3)} at pH ${chargeProfilePh.toFixed(1)}`;
      stem.append(title);
      svg.append(stem);

      const marker = document.createElementNS(svgNs, "circle");
      marker.setAttribute("cx", String(x));
      marker.setAttribute("cy", String(y));
      marker.setAttribute("r", "3");
      marker.classList.add("charge-profile-marker", `charge-profile-${chargeClass}`);
      marker.append(title.cloneNode(true));
      svg.append(marker);
    });

    if (!values.length) {
      drawText((left + right) / 2, (top + bottom) / 2, "Select at least one residue type", "middle");
    }

    drawText(left, 278, "1", "start");
    drawText(right, 278, String(sequenceLength || 1), "end");
    drawText((left + right) / 2, 302, "Residue position in sequence", "middle");
    const yAxisLabel = document.createElementNS(svgNs, "text");
    yAxisLabel.setAttribute("x", "15");
    yAxisLabel.setAttribute("y", String((top + bottom) / 2));
    yAxisLabel.setAttribute("text-anchor", "middle");
    yAxisLabel.setAttribute("transform", `rotate(-90 15 ${(top + bottom) / 2})`);
    yAxisLabel.classList.add("chart-axis-label");
    yAxisLabel.textContent = "Residue charge";
    svg.append(yAxisLabel);
  }

  drawProfile();
  card.append(svg);
  attachChartTooltip(
    svg,
    card,
    () => points.length,
    (index) => {
      const { residue, charge } = points[index];
      const chainLabel = residue.chain === "Sequence" ? "" : ` · Chain ${residue.chain}`;
      const terminalLabel = residue.isNTerminal
        ? " · N-terminus"
        : residue.isCTerminal
          ? " · C-terminus"
          : "";
      return `pH ${chargeProfilePh.toFixed(1)} · Residue ${residue.residueNumber}${chainLabel} · ${residue.fullName} (${residue.abbreviation}/${residue.residue}) · Charge ${charge.toFixed(3)}${terminalLabel}`;
    },
    () => points.map((point) => point.x),
  );
  slider.addEventListener("input", () => {
    chargeProfilePh = Number(slider.value);
    valueLabel.value = chargeProfilePh.toFixed(1);
    valueLabel.textContent = chargeProfilePh.toFixed(1);
    svg.setAttribute(
      "aria-label",
      `Residue charge at pH ${chargeProfilePh.toFixed(1)}`,
    );
    drawProfile();
    if (byId("globalSearch").value) updateSearch(byId("globalSearch").value);
  });
  return card;
}

function renderChemistry(data) {
  const panel = node("div", "category-panel");
  const charge = block(
    "Residue charge profile",
    "",
    "",
  );
  charge.append(renderChargeChart(data));
  const chargeGroups = block(
    "Residue charge groups at native pH",
    "",
    "protparam",
  );
  chargeGroups.append(renderBarChart(groupComposition(data.composition, "chemistry")));
  const properties = block(
    "Composition and physicochemical properties",
    "",
    "protparam",
  );
  properties.append(
    createTable(["Property", "Value"], data.chemistry, [], "chemistry", "property"),
  );
  panel.append(charge, chargeGroups, properties);
  return panel;
}

function renderFeatures(data) {
  const panel = node("div", "category-panel");
  panel.append(referenceHeading("Sequence feature matches", "features"));
  const table = createTable(["Feature", "Result"], data.features, [], "features", "feature");
  if (appSettings.enableReferenceLinks) {
    const references = ["glycosylation", "peptide-cutter", "hydrophobicity"];
    table.querySelectorAll("tbody tr").forEach((row, index) => {
      const label = row.cells[0].textContent;
      const reference = references[index] || "features";
      if (reference !== "features") {
        const link = node("a", "reference-link", label);
        addParameterTooltip(link, label);
        link.href = "#";
        link.dataset.reference = reference;
        row.cells[0].replaceChildren(link);
      }
    });
  }
  panel.append(table);
  panel.append(
    node(
      "p",
      "note",
      "Motifs and cleavage positions are sequence-pattern matches, not evidence of biological processing or post-translational modification.",
    ),
  );
  return panel;
}

function renderCleavage(data) {
  const panel = node("div", "category-panel");
  panel.append(referenceHeading("Cleavage-site candidates", "peptide-cutter"));
  panel.append(node(
    "p",
    "note",
    "Positions are 1-based cut boundaries. Enzyme specificity is simplified; signal-peptide marks are heuristic candidates, not validated processing sites.",
  ));
  const tracks = node("section", "cleavage-tracks");
  const rows = Object.entries(data.cleavageSites || {}).map(([enzyme, positions]) => [
    enzyme,
    positions.join(", ") || "None detected",
  ]);
  rows.push([
    "Signal peptide (heuristic)",
    (data.signalPeptideCleavageCandidates || []).join(", ") || "None detected",
  ]);
  rows.forEach(([label, value], rowIndex) => {
    const row = node("div", "cleavage-row");
    row.id = `search-target-cleavage-site-${rowIndex}`;
    row.tabIndex = -1;
    row.append(addParameterTooltip(node("strong", "cleavage-label", label), label));
    const track = node("div", "cleavage-track");
    track.setAttribute("aria-label", `${label} cleavage positions`);
    const positions = rowIndex === rows.length - 1
      ? (data.signalPeptideCleavageCandidates || [])
      : (data.cleavageSites || {})[label] || [];
    positions.forEach((position) => {
      const marker = node("span", `cleavage-marker${rowIndex === rows.length - 1 ? " signal-marker" : ""}`);
      marker.style.left = `${Math.max(0, Math.min(100, position / data.sequence.length * 100))}%`;
      marker.title = `${label}: cut after residue ${position}`;
      marker.setAttribute("aria-label", marker.title);
      track.append(marker);
    });
    row.append(track, node("span", "cleavage-values", value));
    tracks.append(row);
  });
  panel.append(tracks);
  return panel;
}

function renderAntibody(data) {
  const panel = node("div", "category-panel");
  panel.append(referenceHeading("Antibody sequence summary", "protparam"));
  panel.append(node("p", "note", data.summary));
  panel.append(
    createTable(
      ["Component", "Length", "Molecular weight"],
      data.rows,
      [1, 2],
      "antibody",
      "component",
    ),
  );
  return panel;
}

const CATEGORY_RENDERERS = {
  overview: renderOverview,
  composition: renderComposition,
  hydrophobicity: renderHydrophobicity,
  chemistry: renderChemistry,
  features: renderFeatures,
  cleavage: renderCleavage,
  antibody: renderAntibody,
};

function renderTabs() {
  const tabs = byId("categoryTabs");
  tabs.replaceChildren();
  visibleCategories.forEach((category) => {
    const button = node(
      "button",
      `category-tab${category === activeCategory ? " active" : ""}`,
      CATEGORY_LABELS[category],
    );
    button.type = "button";
    button.setAttribute("role", "tab");
    button.setAttribute("aria-selected", String(category === activeCategory));
    button.addEventListener("click", () => {
      activeCategory = category;
      renderTabs();
      renderActiveCategory();
    });
    tabs.append(button);
  });
}

function renderActiveCategory() {
  const renderer = CATEGORY_RENDERERS[activeCategory];
  byId("resultsContent").replaceChildren(renderer(currentAnalysis));
}

function collectSearchRows() {
  const rows = [];
  const pushRows = (category, metricRows, targetPrefix) => {
    metricRows.forEach((row, index) => {
      rows.push({
        category,
        label: String(row[0]),
        value: row.slice(1).map(String).join(" · "),
        target: `search-target-${category}-${targetPrefix}-${index}`,
        searchable: row.map(String),
      });
    });
  };
  const pushGraph = (category, label, values, pointLabels, target) => {
    rows.push({
      category,
      label,
      value: `Interactive graph · ${values.length} data points`,
      target,
      searchable: [
        label,
        `${values.length} data points`,
        ...values.map((value) => Number(value).toFixed(3)),
        ...pointLabels,
      ],
    });
  };
  if (currentAnalysis.context === "antibody") {
    pushRows("antibody", currentAnalysis.rows, "component");
    return rows;
  }
  if (visibleCategories.includes("overview")) {
    pushRows("overview", currentAnalysis.overview, "summary");
    pushRows(
      "overview",
      [
        [
          "All cysteine pairs form cystines",
          currentAnalysis.metrics.extinction_coefficient_oxidized,
        ],
        [
          "All cysteines are reduced",
          currentAnalysis.metrics.extinction_coefficient_reduced,
        ],
      ],
      "extinction",
    );
    pushRows(
      "overview",
      [
        [
          "Mammalian reticulocytes (in vitro)",
          currentAnalysis.metrics.estimated_half_life[0],
        ],
        ["Yeast (in vivo)", currentAnalysis.metrics.estimated_half_life[1]],
        ["Escherichia coli (in vivo)", currentAnalysis.metrics.estimated_half_life[2]],
      ],
      "half-life",
    );
    pushRows(
      "overview",
      [
        [
          "Instability index",
          currentAnalysis.metrics.instability_index ?? "Unavailable",
          currentAnalysis.metrics.stability_classification,
        ],
        ["Aliphatic index", currentAnalysis.metrics.aliphatic_index],
      ],
      "stability",
    );
  }
  if (visibleCategories.includes("composition")) {
    pushRows(
      "composition",
      currentAnalysis.composition.map((item) => [
        `${item.fullName} · ${item.abbreviation}/${item.residue}`,
        item.count,
        `${item.percent.toFixed(2)}%`,
      ]),
      "residue",
    );
    rows.slice(-currentAnalysis.composition.length).forEach((row) => {
      const residue = currentAnalysis.composition.find((item) =>
        row.label.includes(`${item.abbreviation}/${item.residue}`),
      )?.residue;
      if (residue) row.target = `search-target-composition-residue-${residue}`;
    });
    const atomCounts = currentAnalysis.metrics.atomic_composition;
    if (atomCounts) {
      const atomicRowsStart = rows.length;
      pushRows(
        "composition",
        [
          ["Carbon", "C", atomCounts.C],
          ["Hydrogen", "H", atomCounts.H],
          ["Nitrogen", "N", atomCounts.N],
          ["Oxygen", "O", atomCounts.O],
          ["Sulfur", "S", atomCounts.S],
        ],
        "atomic",
      );
      rows.slice(atomicRowsStart).forEach((row, index) => {
        row.target = `search-target-composition-atomic-${index}`;
      });
      rows.push({
        category: "composition",
        label: "Atomic formula",
        value: `${currentAnalysis.metrics.formula} · ${currentAnalysis.metrics.total_atoms} atoms`,
        target: "search-target-composition-formula",
        searchable: [
          "Atomic formula",
          String(currentAnalysis.metrics.formula),
          String(currentAnalysis.metrics.total_atoms),
        ],
      });
    }
  }
  if (visibleCategories.includes("hydrophobicity")) {
    pushGraph(
      "hydrophobicity",
      "Hydrophobicity profile",
      currentAnalysis.residueDetails.map((residue) => Number(residue.value)),
      currentAnalysis.residueDetails.map(
        (residue) => `Position ${residue.residueNumber} ${residue.chain} ${residue.residue}`,
      ),
      "search-target-hydrophobicity-profile",
    );
  }
  if (visibleCategories.includes("chemistry")) {
    pushRows("chemistry", currentAnalysis.chemistry, "property");
    const chargeResidues = currentAnalysis.residueDetails.filter((residue) =>
      IONIZABLE_RESIDUES.includes(residue.residue)
      && (selectedChargeResidues === null || selectedChargeResidues.has(residue.residue)),
    );
    pushGraph(
      "chemistry",
      `Residue charge profile at pH ${chargeProfilePh.toFixed(1)}`,
      chargeResidues.map((residue) => residueChargeAtPH(residue, chargeProfilePh)),
      chargeResidues.map((residue) =>
        `Position ${residue.residueNumber} ${residue.chain} ${residue.residue}`,
      ),
      "search-target-chemistry-charge-profile",
    );
  }
  if (visibleCategories.includes("features")) {
    pushRows("features", currentAnalysis.features, "feature");
  }
  if (visibleCategories.includes("cleavage")) {
    Object.entries(currentAnalysis.cleavageSites || {}).forEach(([enzyme, positions], index) => {
      pushRows("cleavage", [[enzyme, positions.join(", ") || "None detected"]], "site");
      rows.at(-1).target = `search-target-cleavage-site-${index}`;
    });
    pushRows(
      "cleavage",
      [[
        "Signal peptide (heuristic)",
        (currentAnalysis.signalPeptideCleavageCandidates || []).join(", ") || "None detected",
      ]],
      "site",
    );
    rows.at(-1).target = `search-target-cleavage-site-${Object.keys(currentAnalysis.cleavageSites || {}).length}`;
  }
  return rows;
}

function updateSearch(query) {
  const term = query.trim().toLocaleLowerCase();
  const searchResults = byId("searchResults");
  const searching = term.length > 0;
  searchResults.hidden = !searching;
  byId("resultsContent").hidden = searching;
  byId("categoryTabs").hidden = searching;
  if (!searching) return;
  const matches = collectSearchRows().filter((row) =>
    row.searchable.join(" ").toLocaleLowerCase().includes(term),
  );
  byId("searchResultsTitle").textContent = `${matches.length} matching value${matches.length === 1 ? "" : "s"}`;
  const body = byId("searchResultsBody");
  body.replaceChildren();
  matches.forEach((row) => {
    const tr = node("tr");
    tr.dataset.target = row.target;
    tr.dataset.category = row.category;
    tr.setAttribute("role", "button");
    tr.setAttribute("aria-label", `Open ${CATEGORY_LABELS[row.category]}: ${row.label}`);
    tr.tabIndex = 0;
    const displayedValues = [CATEGORY_LABELS[row.category], row.label, row.value];
    displayedValues.forEach((value) => {
      const cell = node("td");
      appendSearchHighlight(cell, value, term);
      tr.append(cell);
    });
    const matchingSource = row.searchable.find((value) =>
      value.toLocaleLowerCase().includes(term),
    );
    if (
      matchingSource
      && !displayedValues.some((value) => value.toLocaleLowerCase().includes(term))
    ) {
      const valueCell = tr.cells[2];
      const context = node("span", "search-match-context");
      context.append(document.createTextNode("Match: "));
      appendSearchHighlight(context, matchingSource, term);
      valueCell.append(node("br"), context);
    }
    body.append(tr);
  });
  if (!matches.length) {
    const tr = node("tr");
    const td = node("td", "empty-state", "No matching values");
    td.colSpan = 3;
    tr.append(td);
    body.append(tr);
  }
}

function appendSearchHighlight(container, text, term) {
  const normalizedText = text.toLocaleLowerCase();
  let cursor = 0;
  let matchIndex = normalizedText.indexOf(term, cursor);
  while (matchIndex !== -1) {
    if (matchIndex > cursor) {
      container.append(document.createTextNode(text.slice(cursor, matchIndex)));
    }
    const highlight = node("mark", "search-match", text.slice(matchIndex, matchIndex + term.length));
    container.append(highlight);
    cursor = matchIndex + term.length;
    matchIndex = normalizedText.indexOf(term, cursor);
  }
  if (cursor < text.length || cursor === 0) {
    container.append(document.createTextNode(text.slice(cursor)));
  }
}

function openSearchTarget(resultRow) {
  const category = resultRow.dataset.category;
  const targetId = resultRow.dataset.target;
  if (!category || !visibleCategories.includes(category)) return;
  activeCategory = category;
  renderTabs();
  renderActiveCategory();
  byId("globalSearch").value = "";
  updateSearch("");
  requestAnimationFrame(() => {
    const target = document.getElementById(targetId);
    if (!target) {
      showToast("The matching result is no longer available.", true);
      return;
    }
    target.scrollIntoView({ behavior: "smooth", block: "center", inline: "nearest" });
    target.focus({ preventScroll: true });
    target.classList.remove("search-target-highlight");
    void target.offsetWidth;
    target.classList.add("search-target-highlight");
  });
}

function displayAnalysis(data) {
  currentAnalysis = data;
  byId("downloadPdbButton").disabled = data.pdbDownloadAvailable !== true;
  selectedChargeResidues = null;
  visibleCategories = getCategories(data.context);
  activeCategory = visibleCategories[0];
  byId("globalSearch").value = "";
  byId("searchResults").hidden = true;
  byId("resultsContent").hidden = false;
  byId("categoryTabs").hidden = false;
  updateAnalysisTitle(data);
  byId("resultSubtitle").textContent =
    data.context === "antibody"
      ? data.summary
      : data.context === "structure"
        ? `${data.sequence.length.toLocaleString()} residues · ${data.structureName || `PDB ${data.pdbId}`} · ${data.analysisChains.length > 1 ? `all ${data.analysisChains.length} chains` : `chain ${data.analysisChains[0]}`}`
        : `${data.sequence.length.toLocaleString()} residues · Protein sequence`;
  byId("resultContext").textContent =
    data.context === "antibody"
      ? "ANTIBODY ANALYSIS"
      : data.context === "structure"
        ? "STRUCTURE ANALYSIS"
        : "PROTEIN ANALYSIS";
  renderTabs();
  renderActiveCategory();
  byId("dataNav").disabled = false;
  setView("results");
  const invalid = data.invalidCharacters || [];
  setStatus(
    data.context === "antibody"
      ? "Antibody analysis updated."
      : `Analyzed ${data.sequence.length} residues${invalid.length ? ` · ignored invalid symbols: ${invalid.join(", ")}` : ""}.`,
    "success",
  );
}

function updateAnalysisTitle(data) {
  const title = data.context === "antibody" ? "Antibody sequence summary" : data.name;
  const reference = data.context === "structure" && data.pdbId
    ? `pdb:${data.pdbId}`
    : data.context === "antibody" ? "protparam" : "";
  byId("resultName").replaceChildren(
    appSettings.enableReferenceLinks && reference
      ? (() => {
        const link = node("a", "reference-link", title);
        link.href = "#";
        link.dataset.reference = reference;
        return link;
      })()
      : node("span", "", title),
  );
}

async function submitProtein(event) {
  event.preventDefault();
  const button = event.submitter || byId("proteinForm").querySelector('[type="submit"]');
  setBusy(button, true, "Analyzing…");
  setStatus("Calculating sequence properties…");
  try {
    const result = await invoke(
      "analyzeSequence",
      byId("sequenceInput").value,
      byId("proteinName").value,
      "protein",
    );
    if (!result.ok) {
      setStatus(result.error, "error");
      return;
    }
    displayAnalysis(result.analysis);
  } catch (error) {
    setStatus(error.message, "error");
  } finally {
    setBusy(button, false);
  }
}

async function submitAntibody(event) {
  event.preventDefault();
  const button = event.submitter || byId("antibodyForm").querySelector('[type="submit"]');
  setBusy(button, true, "Analyzing…");
  try {
    const result = await invoke(
      "analyzeAntibody",
      byId("heavyInput").value,
      byId("lightInput").value,
      "Antibody",
      Number(byId("heavyCount").value),
      Number(byId("lightCount").value),
    );
    if (!result.ok) {
      setStatus(result.error, "error");
      return;
    }
    displayAnalysis(result.analysis);
  } catch (error) {
    setStatus(error.message, "error");
  } finally {
    setBusy(button, false);
  }
}

async function fetchStructure(event) {
  event.preventDefault();
  const button = byId("fetchButton");
  const pdbInput = byId("pdbInput");
  if (!pdbInput) {
    setStatus("The PDB identifier field is unavailable. Reload the app and try again.", "error");
    return;
  }
  const pdbId = pdbInput.value.trim();
  if (!/^[A-Za-z0-9]{4}$/.test(pdbId)) {
    const message = "Enter a four-character PDB ID, such as 1A7M.";
    byId("pdbStatus").textContent = message;
    setStatus(message, "error");
    pdbInput.focus();
    return;
  }
  setStructureSelectionEnabled(false);
  setBusy(button, true, "Fetching…");
  byId("pdbStatus").textContent = "Retrieving structure and available protein chains…";
  try {
    const result = await invoke("fetchPdb", pdbId);
    if (!result.ok) {
      byId("pdbStatus").textContent = result.error;
      setStatus(result.error, "error");
      return;
    }
    if (
      !Array.isArray(result.chains)
      || result.chains.length === 0
      || typeof result.structureKey !== "string"
      || typeof result.pdbId !== "string"
    ) {
      throw new Error("The PDB was retrieved, but its chain list could not be read.");
    }
    currentAnalysis = null;
    visibleCategories = [];
    byId("sequenceInput").value = "";
    byId("proteinName").value = "";
    byId("dataNav").disabled = true;
    byId("exportButton").disabled = true;
    setView("input");
    byId("proteinMode").click();
    byId("pdbInput").value = result.pdbId;
    activeStructureKey = result.structureKey;
    activeStructureSource = "fetch";
    populateChains(result.chains);
    byId("downloadPdbButton").disabled = false;
    byId("pdbStatus").textContent = `Loaded PDB ${result.pdbId} with ${result.chains.length} chain(s). Choose a chain or all chains, then analyze.`;
    setStatus("Select the PDB chain(s) to include in the analysis.");
  } catch (error) {
    byId("pdbStatus").textContent = error.message;
    setStatus(error.message, "error");
  } finally {
    setBusy(button, false);
    if (activeStructureKey) setStructureSelectionEnabled(true);
  }
}

function setStructureSelectionEnabled(enabled) {
  const select = byId("chainSelect");
  const button = byId("analyzeChainButton");
  const clearButton = byId("clearStructureButton");
  if (!select || !button || !clearButton) {
    throw new Error("The shared chain-selection controls are unavailable.");
  }
  select.disabled = !enabled;
  button.disabled = !enabled;
  clearButton.disabled = !enabled;
}

function populateChains(chains) {
  const select = byId("chainSelect");
  if (!select) {
    throw new Error("The chain-selection dropdown is unavailable.");
  }
  select.replaceChildren();
  const allOption = node("option", "", `All chains · ${(chains || []).reduce((total, chain) => total + chain.length, 0)} aa`);
  allOption.value = "__all__";
  allOption.selected = true;
  select.append(allOption);
  (chains || []).forEach((chain) => {
    const option = node("option", "", `Chain ${chain.id} · ${chain.length} aa`);
    option.value = chain.id;
    select.append(option);
  });
  setStructureSelectionEnabled(Array.isArray(chains) && chains.length > 0);
}

async function analyzeSelectedChain() {
  const select = byId("chainSelect");
  const button = byId("analyzeChainButton");
  if (!select || !button || select.disabled || !activeStructureKey) {
    setStatus("Fetch or upload a PDB/CIF structure before choosing chains.", "error");
    return;
  }
  setBusy(button, true, "Analyzing…");
  try {
    const chainId = select.value;
    const result = chainId === "__all__"
      ? await invoke("analyzeAllChains", activeStructureKey)
      : await invoke("analyzeChain", activeStructureKey, chainId);
    if (!result.ok) {
      setStatus(result.error, "error");
      return;
    }
    byId("sequenceInput").value = result.analysis.sequence;
    byId("proteinName").value = result.analysis.name;
    const sourceName = result.analysis.structureName || result.analysis.pdbId || "PDB/CIF file";
    const status = `Analyzed ${chainId === "__all__" ? "all chains" : `chain ${chainId}`} from ${sourceName}.`;
    byId(activeStructureSource === "fetch" ? "pdbStatus" : "uploadPdbStatus").textContent = status;
    displayAnalysis(result.analysis);
  } catch (error) {
    setStatus(error.message, "error");
  } finally {
    setBusy(button, false);
    button.disabled = !select || select.options.length <= 1;
  }
}

async function uploadPdb() {
  if (webMode) {
    const file = await chooseFile(".pdb,.ent,.cif,.mmcif");
    if (!file) return;
    try {
      const result = await invoke("uploadStructure", file.name, await file.text());
      showUploadedStructure(result);
    } catch (error) {
      byId("uploadPdbStatus").textContent = error.message;
      setStatus(error.message, "error");
    }
    return;
  }
  try {
    const result = await invoke("openPdb");
    if (result.cancelled) return;
    if (!result.ok) {
      byId("uploadPdbStatus").textContent = result.error;
      setStatus(result.error, "error");
      return;
    }
    activeStructureKey = result.structureKey;
    activeStructureSource = "upload";
    currentAnalysis = null;
    visibleCategories = [];
    byId("sequenceInput").value = "";
    byId("proteinName").value = "";
    byId("dataNav").disabled = true;
    byId("exportButton").disabled = true;
    setView("input");
    byId("proteinMode").click();
    byId("downloadPdbButton").disabled = true;
    populateChains(result.chains);
    byId("uploadPdbStatus").textContent =
      `Loaded ${result.structureName} with ${result.chains.length} chain(s). Choose a chain or all chains, then analyze.`;
    setStatus("Select the uploaded PDB chain(s) to include in the analysis.");
  } catch (error) {
    byId("uploadPdbStatus").textContent = error.message;
    setStatus(error.message, "error");
  }
}

function showUploadedStructure(result) {
  if (!result.ok) {
    byId("uploadPdbStatus").textContent = result.error;
    setStatus(result.error, "error");
    return;
  }
  activeStructureKey = result.structureKey;
  activeStructureSource = "upload";
  currentAnalysis = null;
  visibleCategories = [];
  byId("sequenceInput").value = "";
  byId("proteinName").value = "";
  byId("dataNav").disabled = true;
  byId("exportButton").disabled = true;
  setView("input");
  byId("proteinMode").click();
  byId("downloadPdbButton").disabled = true;
  populateChains(result.chains);
  byId("uploadPdbStatus").textContent =
    `Loaded ${result.structureName} with ${result.chains.length} chain(s). Choose a chain or all chains, then analyze.`;
  setStatus("Select the uploaded PDB chain(s) to include in the analysis.");
}

function chooseFile(accept) {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = accept;
    input.addEventListener("change", () => resolve(input.files?.[0] || null), { once: true });
    input.click();
  });
}

async function clearStructure() {
  const button = byId("clearStructureButton");
  setBusy(button, true, "Clearing…");
  try {
    const result = await invoke("clearPdb");
    if (!result.ok) {
      setStatus(result.error || "Unable to clear the loaded structure.", "error");
      return;
    }
    activeStructureKey = "";
    activeStructureSource = "";
    byId("pdbInput").value = "";
    byId("chainSelect").replaceChildren(
      Object.assign(node("option", "", "All chains"), {
        value: "__all__",
        selected: true,
      }),
    );
    setStructureSelectionEnabled(false);
    byId("downloadPdbButton").disabled = true;
    byId("pdbStatus").textContent = "No structure loaded.";
    byId("uploadPdbStatus").textContent = "No structure file uploaded.";
    if (currentAnalysis?.context === "structure") {
      currentAnalysis = null;
      visibleCategories = [];
      byId("sequenceInput").value = "";
      byId("proteinName").value = "";
      byId("dataNav").disabled = true;
      byId("exportButton").disabled = true;
      setView("input");
    }
    setStatus("Loaded PDB/CIF structure cleared.");
  } catch (error) {
    setStatus(error.message, "error");
  } finally {
    setBusy(button, false);
    button.disabled = !activeStructureKey;
  }
}

async function downloadPdb() {
  if (webMode) {
    window.location.assign("/api/download-pdb");
    return;
  }
  try {
    const result = await invoke("downloadPdb");
    if (result.ok) {
      byId("pdbStatus").textContent = result.message;
      setStatus(result.message, "success");
    } else if (result.error) {
      byId("pdbStatus").textContent = result.error;
      setStatus(result.error, "error");
    }
  } catch (error) {
    byId("pdbStatus").textContent = error.message;
    setStatus(error.message, "error");
  }
}

async function openFasta() {
  if (webMode) {
    const file = await chooseFile(".fasta,.fa,.faa,.txt");
    if (!file) return;
    byId("sequenceInput").value = await file.text();
    byId("proteinName").value = file.name.replace(/\.[^.]+$/, "");
    setStatus(`Loaded ${byId("proteinName").value}. Select Analyze sequence to continue.`);
    return;
  }
  try {
    const result = await invoke("openFasta");
    if (result.ok) {
      byId("sequenceInput").value = result.contents;
      byId("proteinName").value = result.name;
      setStatus(`Loaded ${result.name}. Select Analyze sequence to continue.`);
    } else if (result.error) {
      setStatus(result.error, "error");
    }
  } catch (error) {
    setStatus(error.message, "error");
  }
}

function getNucleotideSequence() {
  const sequence = byId("dnaSequenceInput").value
    .split(/\r?\n/)
    .filter((line) => !line.trim().startsWith(">"))
    .join("")
    .replace(/\s+/g, "")
    .toUpperCase()
    .replace(/U/g, "T");
  if (!sequence) return "";
  const invalid = [...new Set(sequence.match(/[^ACGTN]/g) || [])];
  if (invalid.length) {
    throw new Error(`Unsupported nucleotide symbol${invalid.length > 1 ? "s" : ""}: ${invalid.join(", ")}.`);
  }
  return sequence;
}

function translateFrame(sequence, frame) {
  const reverse = frame < 0;
  const strand = reverse
    ? [...sequence].reverse().map((base) => ({ A: "T", T: "A", C: "G", G: "C", N: "N" })[base]).join("")
    : sequence;
  const offset = Math.abs(frame) - 1;
  let peptide = "";
  for (let index = offset; index + 2 < strand.length; index += 3) {
    const aminoAcid = CODON_TABLE[strand.slice(index, index + 3)] || "X";
    if (aminoAcid === "*") break;
    peptide += aminoAcid;
  }
  return peptide;
}

function updateTranslations() {
  const status = byId("dnaStatus");
  try {
    const sequence = getNucleotideSequence();
    translatedFrames = {};
    for (let frame = 1; frame <= 3; frame += 1) {
      translatedFrames[frame] = translateFrame(sequence, frame);
      translatedFrames[-frame] = translateFrame(sequence, -frame);
    }
    document.querySelectorAll(".translation-frame").forEach((card) => {
      const frame = Number(card.dataset.frame);
      const peptide = translatedFrames[frame];
      const label = frame > 0 ? `+${frame}` : `−${Math.abs(frame)}`;
      const description = card.querySelector(".translation-peptide-preview");
      const enabled = Boolean(sequence && peptide);
      card.querySelector("[data-preview-frame]").disabled = !enabled;
      description.setAttribute("aria-disabled", String(!enabled));
      description.tabIndex = enabled ? 0 : -1;
      description.textContent = peptide
        ? `${peptide.length} amino acids · ${peptide.slice(0, 24)}${peptide.length > 24 ? "…" : ""}`
        : sequence
          ? "No complete codons before stop"
          : "Enter a sequence";
      card.setAttribute("aria-label", `Frame ${label}: ${peptide.length} amino acids`);
    });
    status.textContent = sequence
      ? `${sequence.length} nucleotides ready. Choose one of the six reading frames.`
      : "Enter a DNA or RNA sequence to generate translations.";
    status.classList.remove("error");
  } catch (error) {
    translatedFrames = {};
    document.querySelectorAll(".translation-frame").forEach((card) => {
      card.querySelector("[data-preview-frame]").disabled = true;
      const description = card.querySelector(".translation-peptide-preview");
      description.setAttribute("aria-disabled", "true");
      description.tabIndex = -1;
      description.textContent = "Correct the sequence to translate";
    });
    status.textContent = error.message;
    status.classList.add("error");
  }
}

function selectTranslationFrame(frame) {
  const sequence = translatedFrames[frame];
  if (!sequence) {
    showToast("This reading frame does not contain a complete peptide.", true);
    return;
  }
  const label = frame > 0 ? `+${frame}` : `−${Math.abs(frame)}`;
  const name = byId("dnaNameInput").value.trim();
  byId("translationPreviewDialog").close();
  byId("proteinMode").click();
  byId("sequenceInput").value = sequence;
  byId("proteinName").value = name ? `${name} · frame ${label}` : `Translated frame ${label}`;
  setView("input");
  setStatus(`Loaded ${sequence.length} amino acids from frame ${label}. Starting analysis…`, "success");
  byId("proteinForm").requestSubmit();
}

function showTranslationPreview(frame) {
  const sequence = translatedFrames[frame];
  if (!sequence) return;
  previewFrame = frame;
  const label = frame > 0 ? `+${frame}` : `−${Math.abs(frame)}`;
  byId("translationPreviewHeading").textContent = `Reading frame ${label}`;
  byId("translationPreviewText").value = sequence;
  byId("translationPreviewLength").textContent = `${sequence.length} amino acids`;
  byId("translationPreviewDialog").showModal();
}

function getCurrentThemeColors() {
  const styles = getComputedStyle(document.documentElement);
  return Object.fromEntries(
    THEME_COLOR_KEYS.map((key) => [
      key,
      styles.getPropertyValue(`--${key}`).trim(),
    ]),
  );
}

function applyCustomThemeColors(colors, baseTheme = currentCustomBaseTheme) {
  currentCustomColors = { ...colors };
  currentCustomBaseTheme = baseTheme;
  THEME_COLOR_KEYS.forEach((key) => {
    const color = colors[key];
    if (color && /^#[\da-f]{6}$/i.test(color)) {
      document.documentElement.style.setProperty(`--${key}`, color);
      byId(`themeColor${key.split("-").map((part) => part[0].toUpperCase() + part.slice(1)).join("")}`).value = color;
    }
  });
}

function clearCustomThemeColors() {
  THEME_COLOR_KEYS.forEach((key) => document.documentElement.style.removeProperty(`--${key}`));
  currentCustomColors = null;
  currentCustomBaseTheme = null;
}

function refreshThemeSelectors(selectedValue = byId("themeSelect").value) {
  const themeSelect = byId("themeSelect");
  const savedThemeSelect = byId("savedThemeSelect");
  const previousSavedValue = savedThemeSelect.value;
  const separator = themeSelect.querySelector('option[disabled]');
  themeSelect.replaceChildren(
    new Option("Dark", "Dark"),
    new Option("White", "Light"),
    new Option("System", "System"),
    separator || new Option("──────── Custom themes ────────", "", true, true),
  );
  savedThemeSelect.replaceChildren(new Option("Choose a theme", ""));
  customThemes.forEach((theme) => {
    themeSelect.append(new Option(theme.name, `custom:${theme.id}`));
    savedThemeSelect.append(new Option(theme.name, `custom:${theme.id}`));
  });
  const requestedValue = typeof selectedValue === "string" ? selectedValue : "";
  const value = [...themeSelect.options].some((option) => option.value === requestedValue)
    ? requestedValue
    : appSettings?.themeMode || "Dark";
  themeSelect.value = value;
  const savedValue = previousSavedValue.startsWith("custom:")
    ? previousSavedValue
    : value.startsWith("custom:") ? value : "";
  savedThemeSelect.value = [...savedThemeSelect.options].some(
    (option) => option.value === savedValue
  ) ? savedValue : "";
  byId("deleteCustomTheme").disabled = !savedThemeSelect.value;
}

function readThemeDocument(value) {
  let theme;
  try {
    theme = JSON.parse(value);
  } catch (error) {
    throw new Error(`Theme JSON is invalid: ${error.message}`);
  }
  if (!theme || typeof theme !== "object" || Array.isArray(theme)) {
    throw new Error("A theme must be a JSON object.");
  }
  const colors = theme.colors;
  if (!colors || typeof colors !== "object" || Array.isArray(colors)) {
    throw new Error("A theme must include a colors object.");
  }
  const validColors = {};
  Object.entries(colors).forEach(([key, color]) => {
    if (!THEME_COLOR_KEYS.includes(key)) return;
    if (typeof color !== "string" || !/^#[\da-f]{6}$/i.test(color)) {
      throw new Error(`Color "${key}" must be a six-digit hex value.`);
    }
    validColors[key] = color;
  });
  if (!Object.keys(validColors).length) {
    throw new Error("The theme does not contain any supported colors.");
  }
  const baseTheme = theme.baseTheme || "Dark";
  if (!["Dark", "Light"].includes(baseTheme)) {
    throw new Error("Theme baseTheme must be Dark or Light.");
  }
  return {
    name: typeof theme.name === "string" ? theme.name.trim() : "",
    baseTheme,
    colors: validColors,
  };
}

function previewThemeFromInputs() {
  const colors = Object.fromEntries(
    THEME_COLOR_KEYS.map((key) => [
      key,
      byId(`themeColor${key.split("-").map((part) => part[0].toUpperCase() + part.slice(1)).join("")}`).value,
    ]),
  );
  applyCustomThemeColors(colors);
}

function populateThemeEditor() {
  const colors = currentCustomColors || getCurrentThemeColors();
  THEME_COLOR_KEYS.forEach((key) => {
    const controlId = `themeColor${key.split("-").map((part) => part[0].toUpperCase() + part.slice(1)).join("")}`;
    const color = colors[key];
    byId(controlId).value = /^#[\da-f]{6}$/i.test(color) ? color : "#000000";
  });
  refreshThemeSelectors(byId("themeSelect").value);
  updateThemeJson();
}

function findCustomTheme(themeId) {
  return customThemes.find((theme) => theme.id === themeId);
}

function applyThemeSelection(selectedTheme, updateSettings = true) {
  if (typeof selectedTheme !== "string") selectedTheme = "Dark";
  const savedThemeSelect = byId("savedThemeSelect");
  byId("themeSelect").value = selectedTheme;
  savedThemeSelect.value = selectedTheme.startsWith("custom:") ? selectedTheme : "";
  byId("deleteCustomTheme").disabled = !savedThemeSelect.value;
  if (selectedTheme.startsWith("custom:")) {
    const theme = findCustomTheme(selectedTheme.slice("custom:".length));
    if (!theme) {
      showToast("The selected theme file is no longer available.", true);
      return false;
    }
    if (updateSettings && appSettings) {
      appSettings.selectedTheme = selectedTheme;
      appSettings.themeMode = theme.baseTheme;
      appSettings.effectiveTheme = theme.baseTheme.toLowerCase();
    }
    applyTheme(theme.baseTheme, theme.baseTheme.toLowerCase(), selectedTheme);
    applyCustomThemeColors(theme.colors, theme.baseTheme);
    return true;
  }
  const mode = ["Dark", "Light", "System"].includes(selectedTheme) ? selectedTheme : "Dark";
  const effectiveTheme = mode === "System"
    ? (window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark")
    : mode.toLowerCase();
  if (updateSettings && appSettings) {
    appSettings.selectedTheme = mode;
    appSettings.themeMode = mode;
    appSettings.effectiveTheme = effectiveTheme;
  }
  clearCustomThemeColors();
  applyTheme(mode, effectiveTheme, mode);
  return true;
}

async function loadCustomThemes(announceWarnings = false, preferStoredSelection = false) {
  try {
    const result = await invoke("getCustomThemes");
    if (!result.ok) throw new Error(result.error || "Unable to load custom themes.");
    const previous = JSON.stringify(customThemes);
    const selectedValue = (preferStoredSelection ? appSettings?.selectedTheme : "")
      || byId("themeSelect").value
      || appSettings?.themeMode
      || "Dark";
    customThemes = Array.isArray(result.themes) ? result.themes : [];
    refreshThemeSelectors(selectedValue);
    const selectedId = typeof selectedValue === "string" && selectedValue.startsWith("custom:")
      ? selectedValue.slice("custom:".length)
      : "";
    const selectedTheme = selectedId ? findCustomTheme(selectedId) : null;
    if (selectedId && !selectedTheme) {
      applyThemeSelection(appSettings?.themeMode || "Dark");
      showToast("The active theme file was removed. Switched to a built-in theme.", true);
    } else if (selectedTheme && previous !== JSON.stringify(customThemes)) {
      applyThemeSelection(selectedValue, false);
      if (appSettings) {
        appSettings.selectedTheme = selectedValue;
        appSettings.themeMode = selectedTheme.baseTheme;
        appSettings.effectiveTheme = selectedTheme.baseTheme.toLowerCase();
      }
      if (byId("settingsDialog").open) populateThemeEditor();
    }
    const warning = Array.isArray(result.warnings) ? result.warnings.join("\n") : "";
    if (warning && (announceWarnings || warning !== lastThemeWarning)) {
      showToast(`Some theme files could not be loaded:\n${warning}`, true);
    }
    lastThemeWarning = warning;
  } catch (error) {
    if (announceWarnings || error.message !== lastThemeWarning) showToast(error.message, true);
    lastThemeWarning = error.message;
  }
}

async function openAnalysis() {
  if (webMode) {
    const file = await chooseFile(".md");
    if (!file) return;
    try {
      const result = await invoke("importAnalysis", await file.text());
      if (result.ok) displayAnalysis(result.analysis);
      else showToast(result.error, true);
    } catch (error) {
      showToast(error.message, true);
    }
    return;
  }
  try {
    const result = await invoke("openAnalysis");
    if (result.ok) displayAnalysis(result.analysis);
    else if (!result.cancelled) showToast(result.error, true);
  } catch (error) {
    showToast(error.message, true);
  }
}

function buildSettingsCategories() {
  const container = byId("categorySettings");
  container.replaceChildren();
  Object.entries(CATEGORY_LABELS).forEach(([key, label]) => {
    const choice = node("label", "category-choice");
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.name = key;
    checkbox.checked = key === "overview" || appSettings.categories[key] !== false;
    checkbox.disabled = key === "overview";
    choice.append(checkbox, node("span", "", label));
    container.append(choice);
  });
}

function activateSettingsTab(name) {
  document.querySelectorAll("[data-settings-tab]").forEach((tab) => {
    const active = tab.dataset.settingsTab === name;
    tab.classList.toggle("active", active);
    tab.setAttribute("aria-selected", String(active));
  });
  document.querySelectorAll("[data-settings-panel]").forEach((panel) => {
    const active = panel.dataset.settingsPanel === name;
    panel.classList.toggle("active", active);
    panel.hidden = !active;
  });
  if (name === "themes") {
    populateThemeEditor();
  }
}

function captureSettingsDraft() {
  const categories = {};
  byId("categorySettings").querySelectorAll('input[type="checkbox"]').forEach((checkbox) => {
    categories[checkbox.name] = checkbox.checked;
  });
  return {
    categories,
    selectedTheme: byId("themeSelect").value,
    themeMode: appSettings?.themeMode || "Dark",
    effectiveTheme: appSettings?.effectiveTheme || "dark",
    fontSize: byId("fontSizeSetting").value,
    startMaximized: byId("startMaximized").checked,
    fullScreen: byId("fullScreenSetting").checked,
    enableReferenceLinks: byId("enableReferenceLinks").checked,
    buttonBorders: byId("buttonBorders").checked,
    themeColors: Object.fromEntries(THEME_COLOR_KEYS.map((key) => [
      key,
      byId(`themeColor${key.split("-").map((part) => part[0].toUpperCase() + part.slice(1)).join("")}`).value,
    ])),
    customColors: currentCustomColors ? { ...currentCustomColors } : null,
    customBaseTheme: currentCustomBaseTheme,
    themeName: byId("themeName").value,
    themeImportText: byId("themeImportText").value,
  };
}

function settingsDraftIsDirty() {
  return settingsSnapshot
    && JSON.stringify(captureSettingsDraft()) !== JSON.stringify(settingsSnapshot);
}

function restoreSettingsDraft() {
  if (!settingsSnapshot) return;
  const draft = settingsSnapshot;
  Object.entries(draft.categories).forEach(([key, checked]) => {
    const checkbox = byId("categorySettings").querySelector(`input[name="${key}"]`);
    if (checkbox) checkbox.checked = checked;
  });
  byId("fontSizeSetting").value = draft.fontSize;
  byId("startMaximized").checked = draft.startMaximized;
  byId("fullScreenSetting").checked = draft.fullScreen;
  byId("enableReferenceLinks").checked = draft.enableReferenceLinks;
  byId("buttonBorders").checked = draft.buttonBorders;
  byId("themeName").value = draft.themeName;
  byId("themeImportText").value = draft.themeImportText;
  if (appSettings) {
    appSettings.themeMode = draft.themeMode;
    appSettings.effectiveTheme = draft.effectiveTheme;
    appSettings.selectedTheme = draft.selectedTheme;
  }
  if (!applyThemeSelection(draft.selectedTheme, false)) {
    applyThemeSelection(draft.themeMode, false);
  }
  if (draft.customColors) {
    applyCustomThemeColors(draft.customColors, draft.customBaseTheme);
  } else {
    clearCustomThemeColors();
  }
  THEME_COLOR_KEYS.forEach((key) => {
    const id = `themeColor${key.split("-").map((part) => part[0].toUpperCase() + part.slice(1)).join("")}`;
    byId(id).value = draft.themeColors[key];
  });
  refreshThemeSelectors(draft.selectedTheme);
  settingsSnapshot = null;
}

function requestCloseSettings() {
  if (!settingsDraftIsDirty()) {
    byId("settingsDialog").close();
    return;
  }
  byId("discardChangesDialog").showModal();
}

function openSettings() {
  if (!appSettings) {
    showToast("Settings are still loading. Please try again.", true);
    return;
  }
  buildSettingsCategories();
  byId("fontSizeSetting").value = String(appSettings.fontSize);
  byId("startMaximized").checked = appSettings.startMaximized;
  byId("fullScreenSetting").checked = appSettings.fullScreen;
  byId("enableReferenceLinks").checked = appSettings.enableReferenceLinks;
  byId("buttonBorders").checked = Boolean(appSettings.buttonBorders);
  byId("themeImportFile").value = "";
  populateThemeEditor();
  settingsSnapshot = captureSettingsDraft();
  activateSettingsTab("general");
  byId("settingsDialog").showModal();
}

async function saveSettings() {
  const categories = {};
  byId("categorySettings")
    .querySelectorAll('input[type="checkbox"]')
    .forEach((checkbox) => {
      categories[checkbox.name] = checkbox.checked;
    });

  const selectedTheme = byId("themeSelect").value;
  const settings = {
    categories,
    themeMode: selectedTheme.startsWith("custom:")
      ? appSettings.themeMode
      : selectedTheme,
    selectedTheme,
    fontSize: Number(byId("fontSizeSetting").value),
    startMaximized: byId("startMaximized").checked,
    fullScreen: byId("fullScreenSetting").checked,
    enableReferenceLinks: byId("enableReferenceLinks").checked,
    buttonBorders: byId("buttonBorders").checked,
  };

  try {
    const result = await invoke("saveSettings", JSON.stringify(settings));

    if (!result.ok) {
      showToast(result.error, true);
      return;
    }

    appSettings = result.settings;

    applyTheme(appSettings.themeMode, appSettings.effectiveTheme, appSettings.selectedTheme);

    document.documentElement.dataset.buttonBorders = appSettings.buttonBorders ? "true" : "false";

    if (currentAnalysis) {
      updateAnalysisTitle(currentAnalysis);
      visibleCategories = getCategories(currentAnalysis.context);
      if (!visibleCategories.includes(activeCategory)) activeCategory = visibleCategories[0];
      renderTabs();
      renderActiveCategory();
      if (byId("globalSearch").value) updateSearch(byId("globalSearch").value);
    }

    settingsSnapshot = captureSettingsDraft();
    byId("settingsDialog").close();
    showToast("Settings saved.");
  } catch (error) {
    showToast(error.message, true);
  }
}

function updateThemeJson() {
  const theme = {
    name: byId("themeName").value.trim(),
    baseTheme: currentCustomBaseTheme
      || (appSettings.themeMode === "System"
        ? (appSettings.effectiveTheme === "light" ? "Light" : "Dark")
        : appSettings.themeMode),
    colors: Object.fromEntries(
      THEME_COLOR_KEYS.map((key) => {
        const controlId = `themeColor${key
          .split("-")
          .map((part) => part[0].toUpperCase() + part.slice(1))
          .join("")}`;
        return [key, byId(controlId).value];
      })
    ),
  };

  byId("themeImportText").value = JSON.stringify(theme, null, 2);
}

async function saveCustomTheme() {
  const name = byId("themeName").value.trim();
  if (!name) {
    showToast("Enter a name for the custom theme.", true);
    byId("themeName").focus();
    return;
  }
  const baseTheme = currentCustomBaseTheme
    || (appSettings.themeMode === "System"
      ? (appSettings.effectiveTheme === "light" ? "Light" : "Dark")
      : appSettings.themeMode);
  const theme = { name, baseTheme, colors: getCurrentThemeColors() };
  try {
    const result = await invoke("saveCustomTheme", JSON.stringify(theme));
    if (!result.ok) throw new Error(result.error || "Unable to save the custom theme.");
    await loadCustomThemes();
    const selectedValue = `custom:${result.theme.id}`;
    byId("savedThemeSelect").value = selectedValue;
    byId("themeName").value = result.theme.name;
    byId("themeImportText").value = JSON.stringify(
      { ...theme, name: result.theme.name },
      null,
      2,
    );
    applyThemeSelection(selectedValue);
    showToast(`Saved custom theme "${name}".`);
  } catch (error) {
    showToast(error.message, true);
  }
}

async function deleteCustomTheme() {
  const selectedTheme = byId("savedThemeSelect").value;
  if (!selectedTheme.startsWith("custom:")) {
    showToast("Choose a custom theme to delete.", true);
    return;
  }
  const themeId = selectedTheme.slice("custom:".length);
  try {
    const result = await invoke("deleteCustomTheme", themeId);
    if (!result.ok) throw new Error(result.error || "Unable to delete the custom theme.");
    if (byId("themeSelect").value === selectedTheme) {
      applyThemeSelection(appSettings.themeMode);
    }
    await loadCustomThemes();
    byId("themeName").value = "";
    showToast("Custom theme file deleted.");
  } catch (error) {
    showToast(error.message, true);
  }
}

async function importThemeFile(file) {
  try {
    const contents = await file.text();
    const importedTheme = readThemeDocument(contents);
    const name = importedTheme.name || file.name.replace(/\.[^.]+$/, "");
    const theme = {
      name,
      baseTheme: importedTheme.baseTheme,
      colors: importedTheme.colors,
    };
    // Save the imported theme to the theme folder.
    const result = await invoke("saveCustomTheme", JSON.stringify(theme),);
    if (!result.ok) {
      throw new Error(result.error || "Unable to import theme.");
    }
    // Refresh the saved themes list.
    await loadCustomThemes();
    const selectedValue = `custom:${result.theme.id}`;
    // Select and apply the imported theme.
    byId("savedThemeSelect").value = selectedValue;
    byId("themeName").value = result.theme.name;
    applyThemeSelection(selectedValue);
    populateThemeEditor();
    // Update the JSON editor.
    byId("themeImportText").value = JSON.stringify(
      {
        name: result.theme.name,
        baseTheme: result.theme.baseTheme,
        colors: result.theme.colors,
      },
      null,
      2,
    );
    showToast(`Imported theme "${result.theme.name}".`);
  } catch (error) {
    showToast(`Unable to import theme: ${error.message}`, true);
  } finally {
    byId("themeImportFile").value = "";
  }
}

async function loadThemeDocument() {
  const file = byId("themeImportFile").files?.[0] || null;
  try {
    const contents = file ? await file.text() : byId("themeImportText").value;
    const theme = readThemeDocument(contents);
    if (theme.baseTheme) {
      appSettings.themeMode = theme.baseTheme;
      appSettings.selectedTheme = theme.baseTheme;
      applyTheme(theme.baseTheme, theme.baseTheme.toLowerCase(), theme.baseTheme);
    }
    applyCustomThemeColors(theme.colors, theme.baseTheme || appSettings.themeMode);
    if (theme.name) byId("themeName").value = theme.name;
    showToast(theme.name ? `Loaded theme "${theme.name}".` : "Loaded custom theme.");
  } catch (error) {
    showToast(error.message, true);
  }
}

async function resetSettings() {
  const button = byId("resetSettings");
  setBusy(button, true, "Resetting…");
  try {
    const result = await invoke("resetSettings");
    if (!result.ok) {
      showToast(result.error || "Unable to reset settings.", true);
      return;
    }
    appSettings = result.settings;
    applyThemeSelection("System");
    document.documentElement.dataset.buttonBorders = appSettings.buttonBorders ? "true" : "false";
    buildSettingsCategories();
    byId("fontSizeSetting").value = String(appSettings.fontSize);
    byId("startMaximized").checked = appSettings.startMaximized;
    byId("fullScreenSetting").checked = appSettings.fullScreen;
    byId("enableReferenceLinks").checked = appSettings.enableReferenceLinks;
    byId("buttonBorders").checked = appSettings.buttonBorders;
    byId("themeName").value = "";
    byId("themeImportText").value = "";
    populateThemeEditor();
    if (currentAnalysis) {
      updateAnalysisTitle(currentAnalysis);
      visibleCategories = getCategories(currentAnalysis.context);
      if (!visibleCategories.includes(activeCategory)) activeCategory = visibleCategories[0];
      renderTabs();
      renderActiveCategory();
    }
    settingsSnapshot = captureSettingsDraft();
    showToast("All settings were reset. Theme files were kept.");
  } catch (error) {
    showToast(error.message, true);
  } finally {
    setBusy(button, false);
  }
}

function changeTheme() {
  applyThemeSelection(byId("themeSelect").value);
  if (byId("settingsDialog").open) populateThemeEditor();
}

function displayTestValue(value) {
  if (typeof value === "string") return value;
  if (value === undefined || value === null) return "—";
  return JSON.stringify(value, null, 2);
}

function isSameTestValue(left, right) {
  if (Object.is(left, right)) return true;
  if (Array.isArray(left) || Array.isArray(right)) {
    return Array.isArray(left)
      && Array.isArray(right)
      && left.length === right.length
      && left.every((value, index) => isSameTestValue(value, right[index]));
  }
  if (
    left !== null
    && right !== null
    && typeof left === "object"
    && typeof right === "object"
  ) {
    const leftKeys = Object.keys(left).sort();
    const rightKeys = Object.keys(right).sort();
    return leftKeys.length === rightKeys.length
      && leftKeys.every(
        (key, index) => key === rightKeys[index]
          && isSameTestValue(left[key], right[key]),
      );
  }
  return false;
}

function onlineDiffRows(expected, actual, label = "Result") {
  if (isSameTestValue(expected, actual)) {
    return [{ label, expected, actual, kind: "same" }];
  }

  if (
    expected !== null
    && actual !== null
    && typeof expected === "object"
    && typeof actual === "object"
    && !Array.isArray(expected)
    && !Array.isArray(actual)
  ) {
    const keys = [...new Set([...Object.keys(expected), ...Object.keys(actual)])].sort();
    return keys.flatMap((key) => {
      const path = label ? `${label}.${key}` : key;
      const hasExpected = Object.prototype.hasOwnProperty.call(expected, key);
      const hasActual = Object.prototype.hasOwnProperty.call(actual, key);
      if (!hasExpected) {
        return [{ label: path, expected: undefined, actual: actual[key], kind: "added" }];
      }
      if (!hasActual) {
        return [{ label: path, expected: expected[key], actual: undefined, kind: "missing" }];
      }
      return onlineDiffRows(expected[key], actual[key], path);
    });
  }

  if (Array.isArray(expected) && Array.isArray(actual)) {
    const primitiveArray = [...expected, ...actual].every(
      (value) => value === null || ["string", "number", "boolean"].includes(typeof value),
    );
    if (primitiveArray) {
      const unmatchedActual = [...actual];
      const missing = [];
      const matching = [];
      expected.forEach((value) => {
        const index = unmatchedActual.findIndex((other) => isSameTestValue(value, other));
        if (index < 0) missing.push(value);
        else matching.push(unmatchedActual.splice(index, 1)[0]);
      });
      const unmatchedExpected = [...expected];
      const matchingInActualOrder = actual.filter((value) => {
        const index = unmatchedExpected.findIndex((other) => isSameTestValue(value, other));
        if (index < 0) return false;
        unmatchedExpected.splice(index, 1);
        return true;
      });
      if (!isSameTestValue(matching, matchingInActualOrder)) {
        return [{ label, expected, actual, kind: "changed" }];
      }
      const rows = matching.length
        ? [{ label, expected: matching, actual: matching, kind: "same" }]
        : [];
      missing.forEach((value) => {
        rows.push({
          label: `${label} · ${displayTestValue(value)}`,
          expected: value,
          actual: undefined,
          kind: "missing",
        });
      });
      unmatchedActual.forEach((value) => {
        rows.push({
          label: `${label} · ${displayTestValue(value)}`,
          expected: undefined,
          actual: value,
          kind: "added",
        });
      });
      return rows;
    }
    return [{ label, expected, actual, kind: "changed" }];
  }

  if (typeof expected === "string" && typeof actual === "string") {
    let prefix = 0;
    while (
      prefix < expected.length
      && prefix < actual.length
      && expected[prefix] === actual[prefix]
    ) prefix++;
    let suffix = 0;
    while (
      suffix < expected.length - prefix
      && suffix < actual.length - prefix
      && expected[expected.length - 1 - suffix] === actual[actual.length - 1 - suffix]
    ) suffix++;
    const expectedEnd = expected.length - suffix;
    const actualEnd = actual.length - suffix;
    const expectedDiff = { start: prefix, end: expectedEnd };
    const actualDiff = { start: prefix, end: actualEnd };
    if (expectedEnd === prefix) {
      actualDiff.kind = "added";
      return [{ label, expected, actual, kind: "added", expectedDiff, actualDiff }];
    }
    if (actualEnd === prefix) {
      expectedDiff.kind = "missing";
      return [{ label, expected, actual, kind: "missing", expectedDiff, actualDiff }];
    }
    expectedDiff.kind = "changed";
    actualDiff.kind = "changed";
    return [{ label, expected, actual, kind: "changed", expectedDiff, actualDiff }];
  }

  return [{ label, expected, actual, kind: "changed" }];
}

function appendOnlineValue(cell, value, diff) {
  if (typeof value !== "string" || !diff || diff.end <= diff.start) {
    cell.textContent = displayTestValue(value);
    return;
  }
  cell.append(document.createTextNode(value.slice(0, diff.start)));
  cell.append(
    node("mark", `online-diff-mark ${diff.kind}`, value.slice(diff.start, diff.end)),
  );
  cell.append(document.createTextNode(value.slice(diff.end)));
}

function renderOnlineComparison(comparison) {
  const wrap = node("div", "online-comparison-wrap");
  const table = node("table", "online-comparison-table");
  const identical = isSameTestValue(comparison.expected, comparison.actual);
  const header = node("thead");
  const headerRow = node("tr");
  headerRow.append(node("th", "", "Result"));
  if (identical) {
    headerRow.append(node("th", "", comparison.reference_name || "Validated result"));
  } else {
    headerRow.append(
      node("th", "", comparison.reference_name || "Online tool result"),
      node("th", "", "Application calculation"),
    );
  }
  header.append(headerRow);
  const body = node("tbody");
  onlineDiffRows(comparison.expected, comparison.actual).forEach((difference) => {
    const row = node("tr");
    if (difference.kind !== "same") row.classList.add(`online-diff-${difference.kind}`);
    const label = node("th");
    label.append(node("span", "", difference.label));
    if (difference.kind !== "same") {
      const badgeText = {
        added: "Added",
        changed: "Changed",
        missing: "Missing",
      }[difference.kind];
      label.append(node("span", `online-diff-badge ${difference.kind}`, badgeText));
    }
    if (identical || difference.kind === "same") {
      const value = node("td");
      value.colSpan = identical ? 1 : 2;
      appendOnlineValue(value, difference.expected);
      row.append(label, value);
      body.append(row);
      return;
    }
    const reference = node("td");
    const application = node("td");
    appendOnlineValue(reference, difference.expected, difference.expectedDiff);
    appendOnlineValue(application, difference.actual, difference.actualDiff);
    row.append(label, reference, application);
    body.append(row);
  });
  table.append(header, body);
  wrap.append(table);
  return wrap;
}

function renderTestComparison(comparison) {
  const wrapper = node("div", "test-comparison");
  const matches = isSameTestValue(comparison.expected, comparison.actual);
  if (matches) wrapper.classList.add("single-result");
  const values = matches
    ? [["Validated result", comparison.actual, false]]
    : [
      ["Validation reference", comparison.expected, true],
      ["Application result", comparison.actual, true],
    ];
  values.forEach(([label, value, different]) => {
    const column = node(
      "section",
      `test-comparison-column${different ? " different" : ""}`,
    );
    const heading = node("h4");
    heading.append(node("span", "", label));
    if (different) heading.append(node("span", "test-difference-label", "Difference"));
    column.append(heading, node("pre", "", displayTestValue(value)));
    wrapper.append(column);
  });
  return wrapper;
}

function humanizeTestName(result) {
  let name = String(result.display_name || result.name || result.id || "Unnamed test")
    .split("::")
    .pop()
    .replace(/\[[^\]]*\]$/, "")
    .replace(/^test_/, "")
    .replace(/_/g, " ")
    .trim();
  [
    [/\bscanprosite\b/gi, "ScanProsite"],
    [/\buniprot\b/gi, "UniProt"],
    [/\brcsb\b/gi, "RCSB"],
    [/\bpdb\b/gi, "PDB"],
    [/\bmmcif\b/gi, "mmCIF"],
    [/\bfasta\b/gi, "FASTA"],
    [/\bxml\b/gi, "XML"],
    [/\bjunit\b/gi, "JUnit"],
    [/\bflask\b/gi, "Flask"],
    [/\bapi\b/gi, "API"],
    [/\bph\b/gi, "pH"],
    [/\bpi\b/gi, "pI"],
  ].forEach(([pattern, replacement]) => {
    name = name.replace(pattern, replacement);
  });
  return name ? `${name[0].toLocaleUpperCase()}${name.slice(1)}` : "Unnamed test";
}

function testCategory(result) {
  const declaredCategory = result.category || result.case?.category;
  if (Object.prototype.hasOwnProperty.call(TEST_CATEGORY_LABELS, declaredCategory)) {
    return declaredCategory;
  }
  const text = [
    result.name,
    result.suite,
    result.case?.represents,
    ...(Array.isArray(result.comparisons)
      ? result.comparisons.map((comparison) => comparison.represents)
      : []),
  ].filter(Boolean).join(" ").toLocaleLowerCase();
  const categories = [
    ["antibody", /\b(antibody|fab|fc|heavy chain|light chain)\b/],
    ["structure", /\b(pdb|mmcif|structure|chain|atom_site|seqres)\b/],
    ["charge", /\b(charge|isoelectric|pka|pH|pi)\b/],
    ["hydrophobicity", /\b(hydrophobic|hydropathy|gravy)\b/],
    ["features", /\b(cleavage|glycosyl|sequon|phosphorylation|signal peptide|low complexity|transmembrane)\b/],
    ["composition", /\b(composition|atomic|amino acid counts|residue frequencies|elemental)\b/],
    ["properties", /\b(molecular|weight|half.life|extinction|instability|stability|aliphatic|entropy|aromaticity)\b/],
    ["reporting", /\b(report|export|import|markdown|csv|json)\b/],
    ["application", /\b(flask|bridge|settings|route|api response|application)\b/],
  ];
  const match = categories.find(([, pattern]) => pattern.test(text));
  return match ? match[0] : "other";
}

function latestResultRun(tests) {
  return tests
    .map((test) => test.runAt || "")
    .filter(Boolean)
    .sort((left, right) => String(right).localeCompare(String(left)))[0] || "";
}

function updateTestCount(prefix, tests) {
  const passed = tests.filter((test) => test.result === "passed").length;
  const skipped = tests.filter((test) => test.result === "skipped").length;
  const failed = tests.filter((test) => test.result === "failed").length;
  byId(`${prefix}Total`).textContent = String(tests.length);
  byId(`${prefix}Passed`).textContent = `${passed} passed`;
  byId(`${prefix}Skipped`).textContent = `${skipped} skipped`;
  byId(`${prefix}Failed`).textContent = `${failed} failed`;
  const lastRun = latestResultRun(tests);
  byId(`${prefix}LastRun`).textContent = lastRun
    ? `Last run: ${new Date(lastRun).toLocaleString()}`
    : "Not run yet";
}

function createTestResultItem(result) {
  const online = result.group === "online";
  const showOfflineRawInput = activeTestGroup === "offline" && !online;
  const details = node("details", "test-result-item");
  const summary = node("summary", "test-result-summary");
  summary.append(
    node("span", "test-name", humanizeTestName(result)),
    node("span", `test-status ${result.result || "skipped"}`, result.result || "unknown"),
    node("span", "test-result-meta", `${Number(result.duration || 0).toFixed(3)} s`),
    node(
      "span",
      "test-result-meta",
      result.runAt ? new Date(result.runAt).toLocaleString() : "",
    ),
  );
  details.append(summary);

  const body = node("div", "test-result-detail");
  const description = result.case?.represents
    || `This test checks ${humanizeTestName(result).toLocaleLowerCase()}.`;
  body.append(node("p", "test-case-description", description));
  const outcome = {
    passed: "Passed — the expected behavior was verified.",
    failed: "Failed — review the failure details below.",
    skipped: "Skipped — this check could not run with the available inputs.",
  }[result.result] || `Outcome: ${result.result || "unknown"}.`;
  body.append(node("p", "test-outcome", outcome));
  if (
    showOfflineRawInput
    && result.case?.raw_input !== undefined
    && result.case.raw_input !== null
  ) {
    const input = node("section", "test-case-input");
    input.append(
      node("h4", "", "Raw input"),
      node(
        "pre",
        "",
        result.case.raw_input === ""
          ? "(empty string)"
          : displayTestValue(result.case.raw_input),
      ),
    );
    body.append(input);
  }

  if (Array.isArray(result.comparisons) && result.comparisons.length) {
    result.comparisons.forEach((comparison) => {
      if (comparison.represents) {
        body.append(node("p", "test-case-description", comparison.represents));
      }
      if (
        showOfflineRawInput
        && comparison.raw_input !== undefined
        && result.comparisons.length > 1
      ) {
        const input = node("section", "test-case-input");
        input.append(
          node("h4", "", "Raw input"),
          node("pre", "", displayTestValue(comparison.raw_input)),
        );
        body.append(input);
      }
      body.append(
        online
          ? renderOnlineComparison(comparison)
          : renderTestComparison(comparison),
      );
      if (comparison.reference_url) {
        try {
          const url = new URL(comparison.reference_url);
          if (url.protocol === "https:") {
            const link = node("a", "test-reference-link", comparison.reference_name || "Reference");
            link.href = url.href;
            link.target = "_blank";
            link.rel = "noopener noreferrer";
            body.append(link);
          }
        } catch {
          body.append(node("span", "muted-copy", "Reference link is invalid."));
        }
      }
    });
  } else if (!online && result.case?.expected !== undefined) {
    const expected = node("section", "test-case-input");
    expected.append(
      node("h4", "", "Expected / validation"),
      node("pre", "", displayTestValue(result.case.expected)),
    );
    body.append(expected);
  }

  if (result.notes) {
    const notes = node("section", "test-notes");
    notes.append(
      node("h4", "", result.result === "failed" ? "Failure details" : "Notes / log"),
      node("pre", "", result.notes),
    );
    body.append(notes);
  }
  if (result.link && !(Array.isArray(result.comparisons) && result.comparisons.length)) {
    try {
      const url = new URL(result.link);
      if (url.protocol === "https:") {
        const link = node("a", "test-reference-link", "Open reference source");
        link.href = url.href;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        body.append(link);
      }
    } catch {
      // Ignore malformed stored links.
    }
  }
  details.append(body);
  details.open = result.result === "failed";
  return details;
}

function renderTestingState() {
  if (!testState) return;
  const results = Array.isArray(testState.results) ? testState.results : [];
  const offline = results.filter((result) => (result.group || "offline") === "offline");
  const online = results.filter((result) => result.group === "online");
  updateTestCount("allTest", results);
  updateTestCount("offlineTest", offline);
  updateTestCount("onlineTest", online);
  [
    ["all", "allTestCard"],
    ["offline", "offlineTestCard"],
    ["online", "onlineTestCard"],
  ].forEach(([group, id]) => {
    byId(id).classList.toggle("active", activeTestGroup === group);
  });
  const selectedCategory = byId("testCategoryFilter").value;
  const filtered = results
    .filter(
      (result) => activeTestGroup === "all"
        || (result.group || "offline") === activeTestGroup,
    )
    .filter(
      (result) => selectedCategory === "all"
        || testCategory(result) === selectedCategory,
    )
    .sort((left, right) => String(right.runAt).localeCompare(String(left.runAt)));
  const groupName = {
    all: "All tests",
    offline: "Offline tests",
    online: "Online tests",
  }[activeTestGroup];
  byId("testResultsTitle").textContent = groupName;
  const passed = filtered.filter((test) => test.result === "passed").length;
  const failed = filtered.filter((test) => test.result === "failed").length;
  const skipped = filtered.filter((test) => test.result === "skipped").length;
  byId("testResultsSummary").textContent = filtered.length
    ? `${passed} passed · ${failed} failed · ${skipped} skipped`
    : "No results yet";
  const list = byId("testResultsList");
  list.replaceChildren();
  if (!filtered.length) {
    const hasGroupResults = results.some(
      (result) => activeTestGroup === "all"
        || (result.group || "offline") === activeTestGroup,
    );
    list.append(
      node(
        "p",
        "empty-tests",
        hasGroupResults
          ? `No tests match the ${TEST_CATEGORY_LABELS[selectedCategory] || "selected"} filter.`
          : activeTestGroup === "online"
            ? "No online analysis tests have been run yet. Online checks run only after you confirm their inputs."
            : activeTestGroup === "all"
              ? "No tests have been run yet."
              : "No offline tests have been run yet.",
      ),
    );
  } else {
    filtered.forEach((result) => list.append(createTestResultItem(result)));
  }

  byId("testRunStatus").hidden = !testState.running;
  byId("testRunStatus").textContent = testState.running
    ? `Running ${testState.runningMode} tests… Please wait for the results to update.`
    : "";
  byId("testProgress").hidden = !testState.running;
  byId("testRunLog").textContent = testState.logs || "No test run log is available.";
  const notice = testState.running
    ? "Tests are running in the background. Results will refresh automatically."
    : "Empty inputs skip only tests that depend on them. Online tests send configured sequence or structure data to public APIs only after you confirm the run.";
  byId("testingNotice").textContent = testState.lastError
    ? `${notice} Latest run issue: ${testState.lastError}`
    : notice;

  ["runOfflineTests", "runOnlineTests", "runAllTests"].forEach((id) => {
    byId(id).disabled = Boolean(testState.running);
  });
}

async function loadTestingState() {
  try {
    const result = await invoke("getTestingState");
    if (!result.ok) {
      showToast(result.error || "Unable to load testing status.", true);
      return;
    }
    testState = result;
    renderTestingState();
    window.clearTimeout(testPollTimer);
    if (result.running && activeView === "testing") {
      testPollTimer = window.setTimeout(loadTestingState, 1200);
    }
  } catch (error) {
    showToast(error.message, true);
  }
}

function openTestInputDialog(mode) {
  activeTestMode = mode;
  const inputs = testState?.inputs || {};
  byId("testingInputHeading").textContent = `Run ${mode === "all" ? "all" : mode} tests`;
  byId("testingDialogDescription").textContent = mode === "offline"
    ? "Review and save the inputs. Empty inputs skip only tests that depend on them."
    : "Empty inputs skip only the dependent tests. Online tests send configured sequences and structures to public APIs after you confirm.";
  byId("testSequenceInput").value = inputs.sequence || "";
  byId("testPdbId").value = inputs.pdbId || "";
  byId("testChainId").value = inputs.chainId || "";
  byId("testServiceEmail").value = inputs.serviceEmail || "";
  byId("testInputFile").value = "";
  byId("clearTestFile").checked = false;
  byId("clearTestFile").disabled = false;
  const savedFile = inputs.structureFile || inputs.sequenceFile || "";
  byId("testSavedFile").textContent = savedFile
    ? `Saved file: ${savedFile.split(/[\\/]/).pop()} (kept unless replaced or cleared).`
    : "No saved file input.";
  byId("testInputIssues").hidden = true;
  byId("testInputIssues").textContent = "";
  byId("testingInputDialog").showModal();
}

async function confirmRunTests() {
  const file = byId("testInputFile").files?.[0] || null;
  let fileContent = "";
  if (file) {
    try {
      fileContent = await file.text();
    } catch (error) {
      byId("testInputIssues").textContent = `Unable to read the selected file: ${error.message}`;
      byId("testInputIssues").hidden = false;
      return;
    }
  }
  const settings = {
    sequence: byId("testSequenceInput").value,
    pdbId: byId("testPdbId").value.trim(),
    chainId: byId("testChainId").value.trim(),
    serviceEmail: byId("testServiceEmail").value.trim(),
  };
  const confirmButton = byId("confirmRunTests");
  setBusy(confirmButton, true, "Validating…");
  try {
    const result = await invoke(
      "runTesting",
      activeTestMode,
      JSON.stringify(settings),
      file?.name || "",
      fileContent,
      byId("clearTestFile").checked,
    );
    if (!result.ok) {
      const issues = Array.isArray(result.issues) ? result.issues : [result.error || "Unable to start tests."];
      byId("testInputIssues").textContent = issues.map((issue) => `• ${issue}`).join("\n");
      byId("testInputIssues").hidden = false;
      return;
    }
    byId("testingInputDialog").close();
    activeTestGroup = activeTestMode;
    updateTestingTabs();
    setView("testing");
    showToast(`Started ${activeTestMode} tests.`);
  } catch (error) {
    byId("testInputIssues").textContent = error.message;
    byId("testInputIssues").hidden = false;
  } finally {
    setBusy(confirmButton, false);
  }
}

function updateTestingTabs() {
  [
    ["offline", "offlineTestsTab"],
    ["online", "onlineTestsTab"],
    ["all", "allTestsTab"],
  ].forEach(([group, id]) => {
    const active = activeTestGroup === group;
    byId(id).classList.toggle("active", active);
    byId(id).setAttribute("aria-selected", String(active));
  });
  renderTestingState();
}

function bindDialogDismissals() {
  document.querySelectorAll("dialog").forEach((dialog) => {
    dialog.addEventListener("click", (event) => {
      if (event.target !== dialog) return;
      if (dialog.id === "settingsDialog") requestCloseSettings();
      else dialog.close();
    });
  });
  byId("settingsDialog").addEventListener("cancel", (event) => {
    event.preventDefault();
    requestCloseSettings();
  });
  byId("settingsForm").addEventListener("submit", (event) => {
    event.preventDefault();
    requestCloseSettings();
  });
}

async function exportAnalysis() {
  if (webMode) {
    window.location.assign(`/api/export-analysis?name=${encodeURIComponent(currentAnalysis.name)}`);
    return;
  }
  try {
    const result = await invoke("exportAnalysis", currentAnalysis.name);
    if (result.ok) showToast(result.message);
    else if (!result.cancelled) showToast(result.error, true);
  } catch (error) {
    showToast(error.message, true);
  }
}

function bindEvents() {
  bindDialogDismissals();
  byId("windowCloseButton").addEventListener("click", () => {
    if (webMode) return;
    invoke("closeWindow").catch((error) => showToast(error.message, true));
  });
  byId("windowDragRegion").addEventListener("pointerdown", (event) => {
    if (webMode) return;
    if (event.button !== 0 || event.target.closest("button, a, input, select")) return;
    invoke("startWindowMove").catch((error) => showToast(error.message, true));
  });
  document.addEventListener("pointerdown", (event) => {
    if (webMode) return;
    const edgeSize = 8;
    const atLeft = event.clientX <= edgeSize;
    const atRight = event.clientX >= window.innerWidth - edgeSize;
    const atTop = event.clientY <= edgeSize;
    const atBottom = event.clientY >= window.innerHeight - edgeSize;
    const vertical = atTop ? "top" : atBottom ? "bottom" : "";
    const horizontal = atLeft ? "left" : atRight ? "right" : "";
    const edge = vertical && horizontal
      ? `${vertical}-${horizontal}`
      : vertical || horizontal;
    if (!edge || event.button !== 0) return;
    invoke("startWindowResize", edge).catch((error) => showToast(error.message, true));
  }, true);
  byId("homeNav").addEventListener("click", () => setView("home"));
  byId("mainNav").addEventListener("click", () => setView("input"));
  byId("dnaNav").addEventListener("click", () => setView("dna"));
  byId("dataNav").addEventListener("click", () => setView("results"));
  byId("homeProteinLink").addEventListener("click", () => setView("input"));
  byId("homeDnaLink").addEventListener("click", () => setView("dna"));
  byId("dnaSequenceInput").addEventListener("input", updateTranslations);
  byId("dnaFileInput").addEventListener("change", async () => {
    const file = byId("dnaFileInput").files?.[0];
    if (!file) return;
    try {
      byId("dnaSequenceInput").value = await file.text();
      if (!byId("dnaNameInput").value.trim()) {
        byId("dnaNameInput").value = file.name.replace(/\.[^.]+$/, "");
      }
      updateTranslations();
    } catch (error) {
      byId("dnaStatus").textContent = `Unable to read the selected file: ${error.message}`;
      byId("dnaStatus").classList.add("error");
    }
  });
  byId("translationFrames").addEventListener("click", (event) => {
    const previewButton = event.target.closest("[data-preview-frame]");
    if (previewButton && !previewButton.disabled) {
      showTranslationPreview(Number(previewButton.dataset.previewFrame));
      return;
    }
    const sequence = event.target.closest("[data-use-frame]");
    if (sequence && sequence.getAttribute("aria-disabled") !== "true") {
      selectTranslationFrame(Number(sequence.dataset.useFrame));
    }
  });
  byId("translationFrames").addEventListener("keydown", (event) => {
    const sequence = event.target.closest("[data-use-frame]");
    if (
      !sequence
      || sequence.getAttribute("aria-disabled") === "true"
      || (event.key !== "Enter" && event.key !== " ")
    ) return;
    event.preventDefault();
    selectTranslationFrame(Number(sequence.dataset.useFrame));
  });
  byId("closeTranslationPreview").addEventListener("click", () => {
    byId("translationPreviewDialog").close();
  });
  byId("useTranslation").addEventListener("click", () => {
    if (previewFrame !== null) selectTranslationFrame(previewFrame);
  });
  byId("copyTranslation").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(byId("translationPreviewText").value);
      showToast("Peptide sequence copied.");
    } catch (error) {
      showToast(`Unable to copy the peptide sequence: ${error.message}`, true);
    }
  });
  byId("testingNav").addEventListener("click", () => setView("testing"));
  byId("runOfflineTests").addEventListener("click", async () => {
    await loadTestingState();
    openTestInputDialog("offline");
  });
  byId("runOnlineTests").addEventListener("click", async () => {
    await loadTestingState();
    openTestInputDialog("online");
  });
  byId("runAllTests").addEventListener("click", async () => {
    await loadTestingState();
    openTestInputDialog("all");
  });
  byId("confirmRunTests").addEventListener("click", confirmRunTests);
  byId("testInputFile").addEventListener("change", () => {
    byId("clearTestFile").disabled = Boolean(byId("testInputFile").files?.length);
  });
  byId("offlineTestsTab").addEventListener("click", () => {
    activeTestGroup = "offline";
    updateTestingTabs();
  });
  byId("onlineTestsTab").addEventListener("click", () => {
    activeTestGroup = "online";
    updateTestingTabs();
  });
  byId("allTestsTab").addEventListener("click", () => {
    activeTestGroup = "all";
    updateTestingTabs();
  });
  document.querySelectorAll(".test-count-card").forEach((card) => {
    card.addEventListener("click", () => {
      activeTestGroup = card.dataset.testGroup;
      updateTestingTabs();
    });
  });
  byId("testCategoryFilter").addEventListener("change", renderTestingState);
  byId("sidebarToggle").addEventListener("click", () => {
    const collapsed = byId("sidebar").classList.toggle("collapsed");
    byId("appShell").classList.toggle("sidebar-is-collapsed", collapsed);
    byId("sidebarToggle").textContent = collapsed ? "›" : "‹";
    byId("sidebarToggle").title = collapsed ? "Expand sidebar" : "Collapse sidebar";
    byId("sidebarToggle").setAttribute(
      "aria-label",
      collapsed ? "Expand sidebar" : "Collapse sidebar",
    );
  });
  byId("themeSelect").addEventListener("change", changeTheme);
  byId("savedThemeSelect").addEventListener("change", () => {
    const value = byId("savedThemeSelect").value;
    byId("deleteCustomTheme").disabled = !value;
    if (!value) return;
    const theme = findCustomTheme(value.slice("custom:".length));
    if (!theme) return;
    applyThemeSelection(value);
    populateThemeEditor();
    byId("themeName").value = theme.name;
    byId("themeImportText").value = JSON.stringify(
      {
        name: theme.name,
        baseTheme: theme.baseTheme,
        colors: theme.colors,
      },
      null,
      2,
    );
  });
  byId("settingsButton").addEventListener("click", openSettings);
  byId("saveSettings").addEventListener("click", saveSettings);
  byId("resetSettings").addEventListener("click", resetSettings);
  byId("cancelSettings").addEventListener("click", requestCloseSettings);
  byId("closeSettings").addEventListener("click", requestCloseSettings);
  document.querySelectorAll("[data-settings-tab]").forEach((tab) => {
    tab.addEventListener("click", () => activateSettingsTab(tab.dataset.settingsTab));
  });
  byId("closeDiscardPrompt").addEventListener("click", () => {
    byId("discardChangesDialog").close();
  });
  byId("stayInSettings").addEventListener("click", () => {
    byId("discardChangesDialog").close();
  });
  byId("discardSettings").addEventListener("click", () => {
    byId("discardChangesDialog").close();
    restoreSettingsDraft();
    byId("settingsDialog").close();
  });
  document.querySelectorAll("[data-theme-color]").forEach((input) => {
    input.addEventListener("input", () => {
      previewThemeFromInputs();
      updateThemeJson();
    });
  });
  byId("saveCustomTheme").addEventListener("click", saveCustomTheme);
  byId("deleteCustomTheme").addEventListener("click", deleteCustomTheme);
  byId("importThemeButton").addEventListener("click", () => {
    byId("themeImportFile").click();
  });
  byId("importThemeButton").addEventListener("click", () => {
    byId("themeImportFile").click();
  });
  byId("themeImportFile").addEventListener("change", async () => {
    const file = byId("themeImportFile").files?.[0];
    if (!file) return;
    await importThemeFile(file);
  });
  byId("fetchForm").addEventListener("submit", fetchStructure);
  byId("analyzeChainButton").addEventListener("click", analyzeSelectedChain);
  byId("clearStructureButton").addEventListener("click", clearStructure);
  byId("downloadPdbButton").addEventListener("click", downloadPdb);
  byId("uploadPdbButton").addEventListener("click", uploadPdb);
  byId("proteinForm").addEventListener("submit", submitProtein);
  byId("antibodyForm").addEventListener("submit", submitAntibody);
  byId("proteinMode").addEventListener("click", () => {
    byId("proteinMode").classList.add("active");
    byId("antibodyMode").classList.remove("active");
    byId("proteinMode").setAttribute("aria-pressed", "true");
    byId("antibodyMode").setAttribute("aria-pressed", "false");
    byId("proteinForm").hidden = false;
    byId("antibodyForm").hidden = true;
  });
  byId("antibodyMode").addEventListener("click", () => {
    byId("antibodyMode").classList.add("active");
    byId("proteinMode").classList.remove("active");
    byId("antibodyMode").setAttribute("aria-pressed", "true");
    byId("proteinMode").setAttribute("aria-pressed", "false");
    byId("proteinForm").hidden = true;
    byId("antibodyForm").hidden = false;
  });
  byId("importFastaButton").addEventListener("click", openFasta);
  byId("importAnalysisButton").addEventListener("click", openAnalysis);
  byId("exampleButton").addEventListener("click", () => {
    byId("proteinMode").click();
    byId("proteinName").value = "Example protein";
    byId("sequenceInput").value = EXAMPLE_SEQUENCE;
    setStatus("Example sequence loaded. Select Analyze sequence to continue.");
  });
  byId("clearButton").addEventListener("click", () => {
    byId("sequenceInput").value = "";
    byId("proteinName").value = "";
    byId("heavyInput").value = "";
    byId("lightInput").value = "";
    currentAnalysis = null;
    visibleCategories = [];
    byId("dataNav").disabled = true;
    byId("exportButton").disabled = true;
    setView("input");
    setStatus("Sequence inputs cleared.");
  });
  byId("globalSearch").addEventListener("input", (event) => updateSearch(event.target.value));
  byId("clearSearch").addEventListener("click", () => {
    byId("globalSearch").value = "";
    updateSearch("");
    byId("globalSearch").focus();
  });
  byId("searchResultsBody").addEventListener("click", (event) => {
    const resultRow = event.target.closest("tr[data-target]");
    if (resultRow) openSearchTarget(resultRow);
  });
  byId("searchResultsBody").addEventListener("keydown", (event) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    const resultRow = event.target.closest("tr[data-target]");
    if (!resultRow) return;
    event.preventDefault();
    openSearchTarget(resultRow);
  });
  document.addEventListener("click", async (event) => {
    const referenceLink = event.target.closest("a[data-reference]");
    if (!referenceLink) return;
    event.preventDefault();
    try {
      const result = await invoke("openReference", referenceLink.dataset.reference);
      if (!result.ok) showToast(result.error, true);
      else if (webMode && result.url) window.open(result.url, "_blank", "noopener");
    } catch (error) {
      showToast(error.message, true);
    }
  });
  byId("backToInput").addEventListener("click", () => setView("input"));
  byId("exportButton").addEventListener("click", exportAnalysis);
  document.addEventListener("keydown", (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
      event.preventDefault();
      if (!byId("searchControl").hidden) byId("globalSearch").focus();
    }
  });
}

function initialize() {
  bindEvents();
  setView("home");
  if (typeof qt === "undefined" || !qt.webChannelTransport) {
    webMode = true;
    byId("windowCloseButton").hidden = true;
    byId("startMaximized").closest(".setting-row").hidden = true;
    byId("fullScreenSetting").closest(".setting-row").hidden = true;
    byId("windowSettingsLegend").textContent = "Text and references";
    fetch("/api/state")
      .then((response) => response.json())
      .then(async (state) => {
        appSettings = state;
        await loadCustomThemes(false, true);
        applyThemeSelection(byId("themeSelect").value);
        document.documentElement.dataset.buttonBorders = appSettings.buttonBorders ? "true" : "false";
        setView("home");
        window.clearInterval(themeRefreshTimer);
        themeRefreshTimer = window.setInterval(() => loadCustomThemes(), 2000);
      })
      .catch((error) => setStatus(`Unable to connect to the Flask server: ${error.message}`, "error"));
    return;
  }
  new QWebChannel(qt.webChannelTransport, (channel) => {
    bridge = channel.objects.bridge;
    bridge.getInitialState(async (raw) => {
      try {
        appSettings = JSON.parse(raw);
        await loadCustomThemes(false, true);
        applyThemeSelection(byId("themeSelect").value);
        document.documentElement.dataset.buttonBorders = appSettings.buttonBorders ? "true" : "false";
        setView("home");
        themeRefreshTimer = window.setInterval(() => loadCustomThemes(), 2000);
        if (bridge.systemThemeChanged) {
          bridge.systemThemeChanged.connect((theme) => {
            if (appSettings.themeMode === "System") {
              appSettings.effectiveTheme = theme;
              applyTheme("System", theme, appSettings.selectedTheme || "System");
            }
          });
        }
      } catch (error) {
        setStatus(`Unable to load application settings: ${error.message}`, "error");
      }
    });
  });
}

document.addEventListener("DOMContentLoaded", initialize);
