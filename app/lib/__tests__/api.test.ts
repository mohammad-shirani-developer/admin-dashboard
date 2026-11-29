import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  ApiError,
  createUser,
  deleteUser,
  fetchUsers,
  updateProduct,
  updateUser,
} from "../api";

/* The client is thin now, so these tests target the two behaviors that
   still live in it: the read retry pipeline (3 attempts, transient-only)
   and the strict single-attempt write pipeline. Server-side validation,
   auth and persistence are covered by the route handlers + E2E probes. */

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

const fetchMock = vi.fn<typeof globalThis.fetch>();

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  fetchMock.mockReset();
  vi.restoreAllMocks();
});

describe("fetchUsers (read pipeline)", () => {
  it("returns the users array from the /api/users envelope", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({ users: [{ id: 1, name: "Admin Demo" }] }),
    );

    const users = await fetchUsers();

    expect(users).toEqual([{ id: 1, name: "Admin Demo" }]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/users");
  });

  it("retries transient 5xx failures and succeeds on a later attempt", async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ message: "boom" }, 503))
      .mockResolvedValueOnce(jsonResponse({ users: [{ id: 2 }] }));

    vi.useFakeTimers({ shouldAdvanceTime: true });
    /* Attach the handler BEFORE advancing timers — otherwise a rejection
       that fires mid-advance is flagged as an unhandled rejection. */
    const pending = expect(fetchUsers()).resolves.toEqual([{ id: 2 }]);
    await vi.advanceTimersByTimeAsync(600);
    await pending;
    vi.useRealTimers();

    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("gives up after all three attempts when the 5xx keeps repeating", async () => {
    fetchMock.mockImplementation(async () =>
      jsonResponse({ message: "still down" }, 500),
    );

    vi.useFakeTimers({ shouldAdvanceTime: true });
    const assertion = expect(fetchUsers()).rejects.toBeInstanceOf(ApiError);
    await vi.advanceTimersByTimeAsync(2000);
    await assertion;
    vi.useRealTimers();

    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("does NOT retry 4xx answers (they can never succeed)", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({ message: "Sign in to access the API" }, 401),
    );

    await expect(fetchUsers()).rejects.toMatchObject({
      name: "ApiError",
      status: 401,
      message: "Sign in to access the API",
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("wraps failures in an ApiError after exhausting retries", async () => {
    fetchMock.mockRejectedValue(new TypeError("fetch failed"));

    vi.useFakeTimers({ shouldAdvanceTime: true });
    const assertion = expect(fetchUsers()).rejects.toBeInstanceOf(ApiError);
    await vi.advanceTimersByTimeAsync(2000);
    await assertion;
    vi.useRealTimers();

    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
});

describe("mutations (write pipeline)", () => {
  it("createUser posts to /api/users and returns the REAL server id", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({
        user: { id: 9, name: "New Person", email: "new@demo.com" },
      }),
    );

    const user = await createUser({
      name: "New Person",
      email: "new@demo.com",
      role: "User",
      status: "Active",
    });

    expect(user.id).toBe(9);
    const [path, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(path).toBe("/api/users");
    expect(init.method).toBe("POST");
  });

  it("createUser surfaces the server's 409 message without retrying", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(
        { message: 'A user with email "taken@demo.com" already exists' },
        409,
      ),
    );

    await expect(
      createUser({
        name: "Dup",
        email: "taken@demo.com",
        role: "User",
        status: "Active",
      }),
    ).rejects.toMatchObject({ status: 409 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("updateUser PUTs the full write input to /api/users/:id", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({ user: { id: 3, name: "Renamed" } }),
    );

    const user = await updateUser({
      id: 3,
      name: "Renamed",
      email: "renamed@demo.com",
      role: "Manager",
      status: "Inactive",
    });

    expect(user.name).toBe("Renamed");
    const [path, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(path).toBe("/api/users/3");
    expect(init.method).toBe("PUT");
    expect(JSON.parse(init.body as string)).toEqual({
      name: "Renamed",
      email: "renamed@demo.com",
      role: "Manager",
      status: "Inactive",
    });
  });

  it("updateProduct serializes the product write input, not the whole entity", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({ product: { id: 5, name: "Keyboard Pro" } }),
    );

    await updateProduct({
      id: 5,
      name: "Keyboard Pro",
      price: 49.9,
      category: "Headphones",
      stock: 12,
      status: "In Stock",
      thumbnail: undefined,
    });

    const [, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(JSON.parse(init.body as string)).toMatchObject({
      name: "Keyboard Pro",
      price: 49.9,
      category: "Headphones",
      stock: 12,
    });
  });

  it("deleteUser never retries even on 5xx", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ message: "boom" }, 500));

    await expect(
      deleteUser({
        id: 2,
        name: "x",
        email: "x@x.dev",
        role: "User",
        status: "Active",
      }),
    ).rejects.toBeInstanceOf(ApiError);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
