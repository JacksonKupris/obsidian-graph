#!/usr/bin/env node
// A task's hidden HTML comment (the security watch's data) is never shown as part of its words.
const assert = require("assert"), env = require("./env"), { VGRules: R } = env.notes();
assert.strictEqual(R.plainTask("Security advisory: MySQL <!-- security-watch:eyJ0eXBl --> "), "Security advisory: MySQL");
assert.strictEqual(R.plainTask("10 updates <!-- security-watch:abc"), "10 updates", "an unclosed one too");
console.log("ok - hidden comments stay hidden");
