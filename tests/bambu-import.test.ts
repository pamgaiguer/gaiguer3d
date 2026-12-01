import test from "node:test";
import assert from "node:assert/strict";
import { zipSync, strToU8 } from "fflate";
import { parseBambuArchive, parseSliceInfo, parseGcode } from "../src/lib/bambu-import.ts";
const plate = `<plate><metadata key="index" value="1"/><metadata key="prediction" value="15089"/><metadata key="weight" value="93.70"/><object name="Part 1" skipped="false"/><object name="Part 2" skipped="false"/><filament id="1" type="PLA" color="#F72323" used_g="93.70"/></plate>`;
test("lê tempo total e peso do formato da lanterna sem inferir quantidade de produtos", () => {
  const [result] = parseSliceInfo(`<config>${plate}</config>`);
  assert.equal(result.grams, 93.7); assert.equal(result.hours, 15089 / 3600);
  assert.equal(result.objects, 2); assert.equal(result.materials[0].type, "PLA");
  assert.equal("pieces" in result, false);
});
test("ZIP extrai apenas metadados e preserva placas separadas", () => {
  const zip = zipSync({ "Metadata/slice_info.config": strToU8(`<config>${plate}${plate.replace('value="1"','value="2"')}</config>`), "Metadata/plate_1.gcode": strToU8("não executar") });
  assert.deepEqual(parseBambuArchive(zip).map(item => item.id), ["1", "2"]);
});
test("projeto não fatiado, ZIP corrompido e XML inválido são rejeitados", () => {
  assert.throws(() => parseBambuArchive(zipSync({ "3D/model.model": strToU8("model") })));
  assert.throws(() => parseBambuArchive(new Uint8Array([1,2,3])));
  assert.throws(() => parseSliceInfo("<config>"));
  assert.throws(() => parseSliceInfo('<!DOCTYPE config [<!ENTITY x "a">]><config/>'));
});
test("metadados ausentes não viram zero; materiais podem fornecer o peso", () => {
  const [result] = parseSliceInfo('<config><plate><filament id="1" used_g="10"/><filament id="2" used_g="20"/></plate></config>');
  assert.equal(result.grams, 30); assert.equal(result.hours, undefined); assert.equal(result.materials.length, 2);
});
test("G-code usa tempo total em vez de apenas tempo do modelo", () => {
  const [result] = parseGcode('; model printing time: 4h 5m 12s; total estimated time: 4h 11m 29s\n; total filament weight [g] : 93.70');
  assert.equal(result.hours, 15089 / 3600); assert.equal(result.grams, 93.7);
  assert.throws(() => parseGcode('G1 X10 Y20'));
});
test("arquivo 3MF com metadados excessivos é rejeitado", () => {
  assert.throws(() => parseBambuArchive(zipSync({ "Metadata/slice_info.config": new Uint8Array(2 * 1024 * 1024 + 1) })));
});

test("soma as três placas da lanterna sem transformar objetos em produtos", async () => {
  const { combinePlates } = await import("../src/lib/bambu-import.ts");
  const result = combinePlates([{ id: "1", grams: 93.7, hours: 15089/3600, materials: [] }, { id: "2", grams: 25.78, hours: 3806/3600, materials: [] }, { id: "3", grams: 4.01, hours: 1240/3600, materials: [] }]);
  assert.ok(Math.abs(result.grams! - 123.49) < 1e-8);
  assert.ok(Math.abs(result.hours! - 20135/3600) < 1e-8);
  assert.equal(combinePlates([{ id: "1", hours: 1, materials: [] }, { id: "2", grams: 2, materials: [] }]).grams, undefined);
});

test("extrai a miniatura PNG da placa como data URL", async () => {
  const { extractThumbnail } = await import("../src/lib/bambu-import.ts");
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
  assert.equal(extractThumbnail(zipSync({ "Metadata/plate_1.png": png })), `data:image/png;base64,${Buffer.from(png).toString("base64")}`);
  assert.equal(extractThumbnail(zipSync({ "Metadata/plate_1.png": strToU8("não é png") })), undefined);
  assert.equal(extractThumbnail(new Uint8Array([1, 2, 3])), undefined);
});
