import assert from "node:assert/strict";
import test from "node:test";
import { parseCsvProducts } from "./csv.ts";

test("groups CSV variant rows while preserving quoted commas and newlines", () => {
  const csv = [
    "name,description,price,currency,category,size,color,stock_quantity,sku,is_active",
    '"Green tea","Loose leaf, organic",12.5,PKR,Tea,100g,Green,8,GT-100,true',
    '"Green tea","Loose leaf, organic",12.5,PKR,Tea,250g,Green,3,GT-250,true',
    "",
  ].join("\r\n");

  const [product] = parseCsvProducts(csv);
  assert.equal(product.name, "Green tea");
  assert.equal(product.description, "Loose leaf, organic");
  assert.equal(product.variants.length, 2);
  assert.equal(product.variants[1].size, "250g");
  assert.equal(product.variants[1].stock_quantity, 3);
});

test("rejects malformed or incomplete catalog rows", () => {
  assert.throws(() => parseCsvProducts('name,price\n"Unclosed,12'), /unclosed quoted field/i);
  assert.throws(() => parseCsvProducts("name,price\nTea,"), /price must be between 0/i);
  assert.throws(() => parseCsvProducts("name,price,color,stock_quantity\nTea,12,Green,"), /needs a non-negative whole-number stock_quantity/i);
  assert.throws(() => parseCsvProducts("name,price\nTea,10000000000"), /price must be between 0/i);
  assert.throws(() => parseCsvProducts("name,price,color,stock_quantity\nTea,12,Green,2147483648"), /needs a non-negative whole-number stock_quantity/i);
});

test("rejects duplicate headers and import batches over the row limit", () => {
  assert.throws(() => parseCsvProducts("name,name,price\nTea,Tea,12"), /duplicate column names/i);
  assert.throws(() => parseCsvProducts("name,price\nTea,12\nCoffee,10", 1), /up to 1 CSV rows/i);
});
