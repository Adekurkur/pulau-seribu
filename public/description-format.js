export const descriptionSizes = { small: 13, large: 20, huge: 26 };
export const descriptionMarks = ['bold', 'italic', 'underline'];
export const descriptionLists = { bullet: 'ul', ordered: 'ol' };

export function descriptionLink(value) {
  if (typeof value !== 'string' || value.length > 2048 || /[\s\\\u0000-\u001f\u007f]/.test(value)) return '';
  if (value.startsWith('/') && !value.startsWith('//')) return value;
  return /^https?:\/\//i.test(value) && URL.canParse(value) ? value : '';
}

export function descriptionText(value) {
  return Array.isArray(value) ? value.map(operation => operation.insert).join('').trim() : value;
}
