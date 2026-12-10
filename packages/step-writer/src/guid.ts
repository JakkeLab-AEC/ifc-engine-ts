const alphabet = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_$";
const uuidPattern = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;
const ifcPattern = /^[0-3][0-9A-Za-z_$]{21}$/;

/** Encode a 128-bit UUID using buildingSMART's 22-character IFC GlobalId alphabet. */
export function compressIfcGuid(uuid: string): string {
  if (!uuidPattern.test(uuid)) throw new Error("Invalid UUID");
  let value = BigInt("0x" + uuid.replaceAll("-", ""));
  let compressed = "";
  for (let index = 0; index < 22; index++) {
    compressed = alphabet[Number(value & 63n)] + compressed;
    value >>= 6n;
  }
  return compressed;
}

/** Decode an IFC GlobalId back to canonical lowercase UUID text. */
export function expandIfcGuid(guid: string): string {
  if (!ifcPattern.test(guid)) throw new Error("Invalid IFC GlobalId");
  let value = 0n;
  for (const char of guid) value = value * 64n + BigInt(alphabet.indexOf(char));
  const hex = value.toString(16).padStart(32, "0");
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join("-");
}
