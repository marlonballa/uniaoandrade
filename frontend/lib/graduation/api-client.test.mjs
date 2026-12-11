import assert from "node:assert/strict";
import fs from "node:fs";
import Module from "node:module";
import path from "node:path";
import { afterEach, test } from "node:test";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const testDirectory = path.dirname(fileURLToPath(import.meta.url));
const BLOB_CLIENT_STUB = path.join(testDirectory, "__stub_vercel_blob_client__.cjs");

let activeBlobUploadImpl = async () => {
  throw new Error("Unexpected @vercel/blob/client upload() call without configured mock.");
};

const blobStubModule = new Module(BLOB_CLIENT_STUB);
blobStubModule.filename = BLOB_CLIENT_STUB;
blobStubModule.exports = {
  upload: (...args) => activeBlobUploadImpl(...args),
};
blobStubModule.loaded = true;
Module._cache[BLOB_CLIENT_STUB] = blobStubModule;

const resolveFilename = Module._resolveFilename;
Module._resolveFilename = function resolveGraduationApiClientAliases(
  request,
  parent,
  isMain,
  options,
) {
  if (request === "@vercel/blob/client") {
    return BLOB_CLIENT_STUB;
  }
  if (request.startsWith("@/lib/graduation/")) {
    const file = request.slice("@/lib/graduation/".length);
    return path.join(testDirectory, file.endsWith(".ts") ? file : `${file}.ts`);
  }
  if (request === "@/lib/blog") {
    return path.resolve(testDirectory, "../blog.ts");
  }

  return resolveFilename.call(this, request, parent, isMain, options);
};

Module._extensions[".ts"] = (loadedModule, filename) => {
  const source = fs.readFileSync(filename, "utf8");
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  });

  loadedModule._compile(compiled.outputText, filename);
};

const loadModule = Module.createRequire(import.meta.url);
const {
  ALLOWED_UPLOAD_IMAGE_TYPES,
  GraduationApiError,
  MAX_UPLOAD_IMAGE_BYTES,
  fetchAdminGraduation,
  runAdminGraduationAction,
  uploadGraduationImage,
  validateUploadImageFile,
} = loadModule("./api-client.ts");

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
  activeBlobUploadImpl = async () => {
    throw new Error("Unexpected @vercel/blob/client upload() call without configured mock.");
  };
});

function createSampleCurriculum() {
  return {
    schemaVersion: 1,
    belts: [
      {
        slug: "branca",
        name: "Faixa Branca",
        grade: "10º Gub",
        beltColor: "white",
        order: 0,
        isCustomDan: false,
      },
    ],
    categories: [
      {
        id: "cat-kibon",
        slug: "kibon-donjak",
        name: "Kibon Donjak",
        description: "Movimentos básicos",
        order: 0,
        visible: true,
      },
    ],
    items: [],
  };
}

test("fetchAdminGraduation sends GET /api/admin/graduation with cache no-store and returns payload", async () => {
  const calls = [];
  const curriculum = createSampleCurriculum();

  globalThis.fetch = async (url, init) => {
    calls.push({ url, init });
    return new Response(JSON.stringify({ curriculum, blobConfigured: true }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  };

  const payload = await fetchAdminGraduation();

  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "/api/admin/graduation");
  assert.equal(calls[0].init?.method, "GET");
  assert.equal(calls[0].init?.cache, "no-store");
  assert.deepEqual(payload, { curriculum, blobConfigured: true });
});

test("runAdminGraduationAction sends POST /api/admin/graduation with JSON header and action body", async () => {
  const calls = [];
  const curriculum = createSampleCurriculum();
  const action = {
    type: "create-category",
    name: "Defesa Pessoal",
    description: "Técnicas de defesa",
    visible: true,
  };

  globalThis.fetch = async (url, init) => {
    calls.push({ url, init });
    return new Response(JSON.stringify({ curriculum, blobConfigured: false }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  };

  const payload = await runAdminGraduationAction(action);

  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "/api/admin/graduation");
  assert.equal(calls[0].init?.method, "POST");
  assert.equal(calls[0].init?.cache, "no-store");
  assert.equal(calls[0].init?.headers?.["Content-Type"], "application/json");
  assert.deepEqual(JSON.parse(calls[0].init?.body), action);
  assert.deepEqual(payload, { curriculum, blobConfigured: false });
});

test("HTTP 401 throws GraduationApiError with status 401 and unauthorized true", async () => {
  globalThis.fetch = async () =>
    new Response(JSON.stringify({ error: "Acesse a área administrativa para continuar." }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });

  await assert.rejects(
    () => fetchAdminGraduation(),
    (error) => {
      assert.ok(error instanceof GraduationApiError);
      assert.equal(error.status, 401);
      assert.equal(error.unauthorized, true);
      assert.equal(error.message, "Acesse a área administrativa para continuar.");
      return true;
    },
  );
});

test("HTTP 400 throws GraduationApiError with status 400, unauthorized false, and server error message", async () => {
  const serverMessage = "Informe o título do movimento ou tópico.";

  globalThis.fetch = async () =>
    new Response(JSON.stringify({ error: serverMessage }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });

  await assert.rejects(
    () =>
      runAdminGraduationAction({
        type: "create-item",
        categoryId: "cat-kibon",
        beltSlug: "branca",
        title: "",
      }),
    (error) => {
      assert.ok(error instanceof GraduationApiError);
      assert.equal(error.status, 400);
      assert.equal(error.unauthorized, false);
      assert.equal(error.message, serverMessage);
      return true;
    },
  );
});

test("HTTP 503 with non-JSON body and rejected fetch throw GraduationApiError with Portuguese fallback", async () => {
  globalThis.fetch = async () =>
    new Response("<html><body>Service Unavailable</body></html>", {
      status: 503,
      headers: { "Content-Type": "text/html" },
    });

  await assert.rejects(
    () => fetchAdminGraduation(),
    (error) => {
      assert.ok(error instanceof GraduationApiError);
      assert.equal(error.status, 503);
      assert.equal(error.unauthorized, false);
      assert.ok(error.message.length > 0);
      assert.doesNotMatch(error.message, /Service Unavailable|<html>/i);
      return true;
    },
  );

  globalThis.fetch = async () => {
    throw new TypeError("Failed to fetch");
  };

  await assert.rejects(
    () => runAdminGraduationAction({ type: "delete-category", categoryId: "cat-1" }),
    (error) => {
      assert.ok(error instanceof GraduationApiError);
      assert.equal(error.status, 0);
      assert.equal(error.unauthorized, false);
      assert.match(error.message, /conectar ao servidor/i);
      return true;
    },
  );
});

test("HTTP 200 with malformed payload throws GraduationApiError with status 502", async () => {
  globalThis.fetch = async () =>
    new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });

  await assert.rejects(
    () => fetchAdminGraduation(),
    (error) => {
      assert.ok(error instanceof GraduationApiError);
      assert.equal(error.status, 502);
      assert.equal(error.unauthorized, false);
      return true;
    },
  );
});

test("validateUploadImageFile accepts valid JPEG/PNG/WebP/AVIF <= 5 MB and rejects invalid files", () => {
  assert.equal(MAX_UPLOAD_IMAGE_BYTES, 5 * 1024 * 1024);
  assert.deepEqual(ALLOWED_UPLOAD_IMAGE_TYPES, [
    "image/jpeg",
    "image/png",
    "image/webp",
    "image/avif",
  ]);

  for (const type of ALLOWED_UPLOAD_IMAGE_TYPES) {
    assert.deepEqual(validateUploadImageFile({ type, size: 1024 }), { ok: true });
  }
  assert.deepEqual(validateUploadImageFile({ type: "image/png", size: MAX_UPLOAD_IMAGE_BYTES }), {
    ok: true,
  });

  const svgResult = validateUploadImageFile({ type: "image/svg+xml", size: 512 });
  assert.equal(svgResult.ok, false);
  assert.ok(svgResult.error.length > 0);

  const pdfResult = validateUploadImageFile({ type: "application/pdf", size: 2048 });
  assert.equal(pdfResult.ok, false);
  assert.ok(pdfResult.error.length > 0);

  const emptyResult = validateUploadImageFile({ type: "image/jpeg", size: 0 });
  assert.equal(emptyResult.ok, false);
  assert.ok(emptyResult.error.length > 0);

  const oversizedResult = validateUploadImageFile({
    type: "image/webp",
    size: MAX_UPLOAD_IMAGE_BYTES + 1,
  });
  assert.equal(oversizedResult.ok, false);
  assert.ok(oversizedResult.error.length > 0);
});

test("uploadGraduationImage validates file, uploads to Blob with safe pathname, and wraps errors", async () => {
  const uploadCalls = [];
  activeBlobUploadImpl = async (pathname, file, options) => {
    uploadCalls.push({ pathname, file, options });
    return { url: "https://example.public.blob.vercel-storage.com/graduation/chute-alto-abc.webp" };
  };

  const validFile = new File([new Uint8Array([1, 2, 3])], "Chute Alto (Faixa Azul).webp", {
    type: "image/webp",
  });
  const url = await uploadGraduationImage(validFile);

  assert.equal(
    url,
    "https://example.public.blob.vercel-storage.com/graduation/chute-alto-abc.webp",
  );
  assert.equal(uploadCalls.length, 1);
  assert.equal(uploadCalls[0].pathname, "graduation/chute-alto-faixa-azul.webp");
  assert.equal(uploadCalls[0].file, validFile);
  assert.deepEqual(uploadCalls[0].options, {
    access: "public",
    handleUploadUrl: "/api/admin/graduation/upload",
  });

  const invalidFile = new File([new Uint8Array([1, 2])], "diagrama.svg", {
    type: "image/svg+xml",
  });
  await assert.rejects(
    () => uploadGraduationImage(invalidFile),
    (error) => {
      assert.ok(error instanceof GraduationApiError);
      assert.equal(error.status, 400);
      return true;
    },
  );
  assert.equal(uploadCalls.length, 1);

  activeBlobUploadImpl = async () => {
    throw new Error("Vercel Blob: Failed to retrieve client token");
  };
  await assert.rejects(
    () => uploadGraduationImage(validFile),
    (error) => {
      assert.ok(error instanceof GraduationApiError);
      assert.equal(error.status, 500);
      assert.equal(error.unauthorized, false);
      assert.ok(error.message.length > 0);
      assert.doesNotMatch(error.message, /Vercel Blob/i);
      return true;
    },
  );
});

test("uploadGraduationImage propagates HTTP 401 GraduationApiError when Blob upload fails due to expired session", async () => {
  const fetchCalls = [];
  activeBlobUploadImpl = async () => {
    throw new Error("Failed to retrieve the client token");
  };
  globalThis.fetch = async (url, init) => {
    fetchCalls.push({ url, init });
    return new Response(
      JSON.stringify({ error: "Acesse a área administrativa para continuar." }),
      {
        status: 401,
        headers: { "Content-Type": "application/json" },
      },
    );
  };

  const validFile = new File([new Uint8Array([1, 2, 3])], "chute.webp", {
    type: "image/webp",
  });

  await assert.rejects(
    () => uploadGraduationImage(validFile),
    (error) => {
      assert.ok(error instanceof GraduationApiError);
      assert.equal(error.status, 401);
      assert.equal(error.unauthorized, true);
      assert.equal(error.message, "Acesse a área administrativa para continuar.");
      return true;
    },
  );

  assert.equal(fetchCalls.length, 1);
  assert.equal(fetchCalls[0].url, "/api/admin/graduation");
  assert.equal(fetchCalls[0].init?.method, "GET");
});
