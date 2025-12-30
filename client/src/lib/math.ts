const fullwidthToHalfwidth: Record<string, string> = {
  '（': '(',
  '）': ')',
  '｛': '{',
  '｝': '}',
  '［': '[',
  '］': ']',
  '＋': '+',
  '－': '-',
  '＝': '=',
  '×': '\\times',
  '÷': '\\div',
  '＜': '<',
  '＞': '>',
  '≤': '\\leq',
  '≥': '\\geq',
  '，': ',',
  '：': ':',
  '；': ';',
  '０': '0',
  '１': '1',
  '２': '2',
  '３': '3',
  '４': '4',
  '５': '5',
  '６': '6',
  '７': '7',
  '８': '8',
  '９': '9',
};

const unicodeArrowsToLatex: Record<string, string> = {
  '→': '\\to',
  '←': '\\leftarrow',
  '↔': '\\leftrightarrow',
  '⇒': '\\Rightarrow',
  '⇐': '\\Leftarrow',
  '⇔': '\\Leftrightarrow',
  '↦': '\\mapsto',
  '↑': '\\uparrow',
  '↓': '\\downarrow',
  '⇑': '\\Uparrow',
  '⇓': '\\Downarrow',
  '↗': '\\nearrow',
  '↘': '\\searrow',
  '↙': '\\swarrow',
  '↖': '\\nwarrow',
  '∞': '\\infty',
  '∂': '\\partial',
  '∇': '\\nabla',
  '∈': '\\in',
  '∉': '\\notin',
  '∋': '\\ni',
  '∅': '\\emptyset',
  '∩': '\\cap',
  '∪': '\\cup',
  '⊂': '\\subset',
  '⊃': '\\supset',
  '⊆': '\\subseteq',
  '⊇': '\\supseteq',
  '≠': '\\neq',
  '≈': '\\approx',
  '≡': '\\equiv',
  '∝': '\\propto',
  '∀': '\\forall',
  '∃': '\\exists',
  '¬': '\\neg',
  '∧': '\\land',
  '∨': '\\lor',
  '⊕': '\\oplus',
  '⊗': '\\otimes',
  '±': '\\pm',
  '∓': '\\mp',
  '√': '\\sqrt',
  '∑': '\\sum',
  '∏': '\\prod',
  '∫': '\\int',
  'α': '\\alpha',
  'β': '\\beta',
  'γ': '\\gamma',
  'δ': '\\delta',
  'ε': '\\varepsilon',
  'ζ': '\\zeta',
  'η': '\\eta',
  'θ': '\\theta',
  'ι': '\\iota',
  'κ': '\\kappa',
  'λ': '\\lambda',
  'μ': '\\mu',
  'ν': '\\nu',
  'ξ': '\\xi',
  'π': '\\pi',
  'ρ': '\\rho',
  'σ': '\\sigma',
  'τ': '\\tau',
  'υ': '\\upsilon',
  'φ': '\\varphi',
  'χ': '\\chi',
  'ψ': '\\psi',
  'ω': '\\omega',
  'Γ': '\\Gamma',
  'Δ': '\\Delta',
  'Θ': '\\Theta',
  'Λ': '\\Lambda',
  'Ξ': '\\Xi',
  'Π': '\\Pi',
  'Σ': '\\Sigma',
  'Φ': '\\Phi',
  'Ψ': '\\Psi',
  'Ω': '\\Omega',
};

const decorativeSymbolsPattern = /[※➤●○•◆◇★☆▲△▼▽■□◎⦿⦾⁂†‡§¶©®™℃℉№℗‼⁇⁈‽⸮¡¿]/g;

const circledNumbersPattern = /[①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳㉑㉒㉓㉔㉕㉖㉗㉘㉙㉚㉛㉜㉝㉞㉟㊱㊲㊳㊴㊵㊶㊷㊸㊹㊺㊻㊼㊽㊾㊿]/g;

const circledNumberMap: Record<string, string> = {
  '①': '1', '②': '2', '③': '3', '④': '4', '⑤': '5',
  '⑥': '6', '⑦': '7', '⑧': '8', '⑨': '9', '⑩': '10',
  '⑪': '11', '⑫': '12', '⑬': '13', '⑭': '14', '⑮': '15',
  '⑯': '16', '⑰': '17', '⑱': '18', '⑲': '19', '⑳': '20',
};

export function sanitizeMathInput(input: string): string {
  if (!input) return input;
  
  let result = input;

  for (const [fullwidth, halfwidth] of Object.entries(fullwidthToHalfwidth)) {
    result = result.split(fullwidth).join(halfwidth);
  }

  for (const [unicode, latex] of Object.entries(unicodeArrowsToLatex)) {
    result = result.split(unicode).join(latex);
  }

  result = result.replace(circledNumbersPattern, (match) => {
    return circledNumberMap[match] || match;
  });

  result = result.replace(decorativeSymbolsPattern, '');

  result = result.replace(/\s+/g, ' ').trim();

  return result;
}
