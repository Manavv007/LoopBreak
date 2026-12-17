export const sampleNodes = [
  { id: 'A', label: 'Checkout screen' },
  { id: 'B', label: 'Finalize checkout fields' },
  { id: 'C', label: 'Payments API' },
  { id: 'D', label: 'Integration test plan' },
  { id: 'E', label: 'Payment reporting' },
];

export const sampleEdges = ['AB', 'BC', 'CA', 'BD', 'DA', 'CE'].map(
  ([from, to]) => ({ id: from + to, from, to }),
);
