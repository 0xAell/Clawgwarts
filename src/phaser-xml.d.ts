// Phaser 3's ParseXML declares a legacy IE fallback, absent from the
// current TypeScript DOM library. Leave that branch opaque.
interface ActiveXObject {
  readonly __legacyXml: unique symbol;
}
