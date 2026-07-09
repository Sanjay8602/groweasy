import { test } from "node:test";
import assert from "node:assert/strict";
import { postProcessRecord, singleLine } from "../src/utils/postProcess.js";

const base = {
  row_index: 0,
  created_at: "2026-05-13 14:20:48",
  name: "John Doe",
  email: "john.doe@example.com",
  country_code: "+91",
  mobile_without_country_code: "9876543210",
  company: "GrowEasy",
  city: "Mumbai",
  state: "Maharashtra",
  country: "India",
  lead_owner: "test@gmail.com",
  crm_status: "GOOD_LEAD_FOLLOW_UP",
  crm_note: "Client is asking to reschedule demo",
  data_source: "leads_on_demand",
  possession_time: "",
  description: "",
};

test("valid record passes through unchanged", () => {
  const result = postProcessRecord(base, {});
  assert.equal(result.skipped, false);
  assert.equal(result.record.email, "john.doe@example.com");
  assert.equal(result.record.crm_status, "GOOD_LEAD_FOLLOW_UP");
});

test("record with neither email nor mobile is skipped", () => {
  const result = postProcessRecord(
    { ...base, email: "", mobile_without_country_code: "" },
    {}
  );
  assert.equal(result.skipped, true);
  assert.match(result.reason, /No email and no mobile/);
});

test("record with only email is kept", () => {
  const result = postProcessRecord({ ...base, mobile_without_country_code: "" }, {});
  assert.equal(result.skipped, false);
});

test("invalid crm_status is blanked", () => {
  const result = postProcessRecord({ ...base, crm_status: "HOT_LEAD" }, {});
  assert.equal(result.record.crm_status, "");
});

test("invalid data_source is blanked", () => {
  const result = postProcessRecord({ ...base, data_source: "facebook" }, {});
  assert.equal(result.record.data_source, "");
});

test("unparseable created_at is blanked and noted", () => {
  const result = postProcessRecord({ ...base, created_at: "not-a-date" }, {});
  assert.equal(result.record.created_at, "");
  assert.match(result.record.crm_note, /Unparseable date/);
});

test("valid created_at survives new Date() check", () => {
  const result = postProcessRecord(base, {});
  assert.ok(!Number.isNaN(new Date(result.record.created_at).getTime()));
});

test("mobile is normalized to digits only", () => {
  const result = postProcessRecord(
    { ...base, mobile_without_country_code: "98765-43210 " },
    {}
  );
  assert.equal(result.record.mobile_without_country_code, "9876543210");
});

test("country code gains + prefix", () => {
  const result = postProcessRecord({ ...base, country_code: "91" }, {});
  assert.equal(result.record.country_code, "+91");
});

test("mobile that is only punctuation triggers skip after normalization", () => {
  const result = postProcessRecord(
    { ...base, email: "", mobile_without_country_code: "---" },
    {}
  );
  assert.equal(result.skipped, true);
});

test("singleLine collapses embedded newlines", () => {
  assert.equal(singleLine("line one\nline two\r\nline three"), "line one; line two; line three");
});
