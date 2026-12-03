export type CsvProduct = {
  name: string;
  description: string;
  price: number;
  currency: string;
  category: string;
  is_active: boolean;
  variants: { sku: string | null; size: string; color: string; stock_quantity: number }[];
};

const MAX_PRICE = 9999999999.99;
const MAX_STOCK = 2147483647;

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;

  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];

    if (quoted) {
      if (character === '"' && text[index + 1] === '"') {
        field += '"';
        index += 1;
      } else if (character === '"') {
        quoted = false;
      } else {
        field += character;
      }
    } else if (character === '"' && field.length === 0) {
      quoted = true;
    } else if (character === ",") {
      row.push(field);
      field = "";
    } else if (character === "\n" || character === "\r") {
      if (character === "\r" && text[index + 1] === "\n") index += 1;
      row.push(field);
      if (row.some((cell) => cell.trim() !== "")) rows.push(row);
      row = [];
      field = "";
    } else {
      field += character;
    }
  }

  if (quoted) throw new Error("The CSV has an unclosed quoted field.");
  row.push(field);
  if (row.some((cell) => cell.trim() !== "")) rows.push(row);
  return rows;
}

export function parseCsvProducts(text: string, maxRows = 500): CsvProduct[] {
  const rows = parseCsv(text.replace(/^\uFEFF/, ""));
  if (rows.length < 2) throw new Error("The CSV needs a header row and at least one product row.");
  if (rows.length - 1 > maxRows) throw new Error(`Import up to ${maxRows} CSV rows at a time.`);

  const headers = rows[0].map((header) => header.trim().toLowerCase());
  if (new Set(headers).size !== headers.length) throw new Error("The CSV contains duplicate column names.");
  const nameIndex = headers.indexOf("name");
  const priceIndex = headers.indexOf("price");
  if (nameIndex < 0 || priceIndex < 0) throw new Error("The CSV must include the name and price columns.");
  const value = (cells: string[], column: string) => {
    const index = headers.indexOf(column);
    return index < 0 ? "" : (cells[index] ?? "").trim();
  };
  const grouped = new Map<string, CsvProduct>();
  const errors: string[] = [];

  rows.slice(1).forEach((cells, rowIndex) => {
    const rowNumber = rowIndex + 2;
    const name = (cells[nameIndex] ?? "").trim();
    const description = value(cells, "description");
    const category = value(cells, "category");
    const currency = (value(cells, "currency") || "PKR").toUpperCase();
    const priceText = (cells[priceIndex] ?? "").trim();
    const price = priceText ? Number(priceText) : Number.NaN;
    const activeText = value(cells, "is_active").toLowerCase();
    const activeByText: Record<string, boolean> = { true: true, yes: true, "1": true, false: false, no: false, "0": false };
    const is_active = activeText ? activeByText[activeText] : true;

    if (!name || name.length > 200) errors.push(`Row ${rowNumber}: name is required and must be at most 200 characters.`);
    if (!Number.isFinite(price) || price < 0 || price > MAX_PRICE) {
      errors.push(`Row ${rowNumber}: price must be between 0 and ${MAX_PRICE}.`);
    }
    if (!/^[A-Z]{3}$/.test(currency)) errors.push(`Row ${rowNumber}: currency must be a 3-letter code.`);
    if (description.length > 4000) errors.push(`Row ${rowNumber}: description is longer than 4000 characters.`);
    if (category.length > 120) errors.push(`Row ${rowNumber}: category is longer than 120 characters.`);
    if (activeText && is_active === undefined) errors.push(`Row ${rowNumber}: is_active must be true/false, yes/no, or 1/0.`);

    const size = value(cells, "size");
    const color = value(cells, "color");
    const sku = value(cells, "sku");
    const stockText = value(cells, "stock_quantity");
    const hasVariant = Boolean(size || color || sku || stockText);
    let stock_quantity = 0;
    if (hasVariant) {
      stock_quantity = Number(stockText);
      if (!stockText || !Number.isSafeInteger(stock_quantity) || stock_quantity < 0 || stock_quantity > MAX_STOCK) {
        errors.push(`Row ${rowNumber}: a variant needs a non-negative whole-number stock_quantity.`);
      }
      if (size.length > 100 || color.length > 100 || sku.length > 100) {
        errors.push(`Row ${rowNumber}: variant size, color, and SKU must be at most 100 characters.`);
      }
    }

    if (!name || !Number.isFinite(price) || price < 0 || price > MAX_PRICE || !/^[A-Z]{3}$/.test(currency)) return;
    const product: CsvProduct = {
      name,
      description,
      price,
      currency,
      category,
      is_active: is_active ?? true,
      variants: [],
    };
    const key = JSON.stringify([name.toLowerCase(), description, price, currency, category.toLowerCase(), product.is_active]);
    const existing = grouped.get(key) ?? product;
    if (hasVariant && Number.isSafeInteger(stock_quantity) && stock_quantity >= 0 && stock_quantity <= MAX_STOCK) {
      existing.variants.push({ sku: sku || null, size, color, stock_quantity });
    }
    grouped.set(key, existing);
  });

  if (errors.length) throw new Error(errors.slice(0, 20).join("\n"));
  return [...grouped.values()];
}
