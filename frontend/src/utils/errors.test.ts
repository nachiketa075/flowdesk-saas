import { AxiosError, AxiosHeaders } from "axios";
import { describe, expect, it } from "vitest";

import { getErrorMessage } from "./errors";

describe("getErrorMessage", () => {
  it("uses the API error message when the backend provides one", () => {
    const error = new AxiosError("Request failed", undefined, undefined, undefined, {
      data: { error: { message: "This order cannot be cancelled" } },
      status: 409,
      statusText: "Conflict",
      headers: {},
      config: { headers: new AxiosHeaders() },
    });

    expect(getErrorMessage(error)).toBe("This order cannot be cancelled");
  });

  it("uses a regular Error message", () => {
    expect(getErrorMessage(new Error("Network unavailable"))).toBe("Network unavailable");
  });

  it("falls back for unknown thrown values", () => {
    expect(getErrorMessage({ reason: "unknown" }, "Please try again")).toBe("Please try again");
  });
});
