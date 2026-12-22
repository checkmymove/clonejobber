import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { hidePrices, splitInstructions, crewInstructions, stripAmounts } from "../.testbuild/app/text.js";

describe("prices hidden from collaborators", () => {
  it("drops pricing lines and keeps what the service includes", () => {
    const description = [
      "Your Service Includes",
      "- 1 Luton Van + 1 Driver + 1 Helper",
      "",
      "Pricing: This quotation is based on an hourly rate, The minimum booking is 3 hours.",
      "",
      "After the initial 3-hour period, additional time is charged at £95 per hour. You only pay for the time used.",
      "Additional Time (if required): £47,.50 per 30 minutes",
      "For removals outside of London, a charge of 40 per hour applies.",
    ].join("\n");
    assert.equal(hidePrices(description), "Your Service Includes\n- 1 Luton Van + 1 Driver + 1 Helper");
  });

  it("keeps the item and cuts its figure", () => {
    assert.equal(hidePrices("10 - Medium Boxes 45 x 45 x 45 centimetres - £2.50"), "10 - Medium Boxes 45 x 45 x 45 centimetres");
    assert.equal(hidePrices("£15 - Large Bubble Wrap 750mm x 50m"), "Large Bubble Wrap 750mm x 50m");
    assert.equal(hidePrices("2 men and a van (£1,250.00 + VAT)"), "2 men and a van");
  });

  it("removes lines that are only money", () => {
    for (const line of ["£95 per hour", "Deposit Paid: £50", "£95", "Total: GBP 285", "Rate £ agreed"]) {
      assert.equal(hidePrices(line), "", line);
    }
  });

  it("leaves ordinary text alone", () => {
    const text = "The unit price is for two people.\nDelivery Address: 40 Old Crabtree Lane HP2 4EX";
    assert.equal(hidePrices(text), text);
  });

  it("strips figures from addresses and parking without losing the line", () => {
    assert.equal(stripAmounts("Permit parking, costs £10 a day"), "Permit parking, costs a day");
    assert.equal(stripAmounts("Flat 4, 137 Alexandra Road, GU14 6RR"), "Flat 4, 137 Alexandra Road, GU14 6RR");
  });
});

describe("job instructions", () => {
  it("drops the delivery line already on screen", () => {
    assert.deepEqual(splitInstructions("Delivery Address: 40 Old Crabtree Lane HP2 4EX\nRing the bell", ["40 Old Crabtree Lane, HP2 4EX"]), {
      delivery: "",
      rest: "Ring the bell",
    });
  });

  it("uses it as the delivery when the job has none", () => {
    assert.deepEqual(splitInstructions("Delivery Address: 40 Old Crabtree Lane", []), { delivery: "40 Old Crabtree Lane", rest: "" });
  });

  it("keeps a delivery line that says something else", () => {
    assert.equal(splitInstructions("Delivery Address: 9 Other Street", ["40 Old Crabtree Lane"]).rest, "Delivery Address: 9 Other Street");
  });

  it("keeps the contract saved in that field away from the crew", () => {
    assert.equal(crewInstructions("TERMS AND CONDITIONS\n1. The client pays..."), "");
    assert.equal(crewInstructions("Company Information\nMoving London Transport"), "");
    assert.equal(crewInstructions("Ring the bell twice"), "Ring the bell twice");
  });
});
