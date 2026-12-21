export const descriptionSizes = { small: 13, large: 20, huge: 26 };
export const descriptionMarks = ['bold', 'italic', 'underline'];

export function descriptionText(value) {
  return Array.isArray(value) ? value.map(operation => operation.insert).join('').trim() : value;
}
