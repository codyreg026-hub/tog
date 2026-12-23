import assert from "node:assert/strict";
import test from "node:test";
import {
  getCloudinaryImagePublicId,
  isCloudinaryUrl,
} from "../lib/cloudinary-images";

test("Cloudinary inspection URLs resolve to the configured image identifier", () => {
  const imageUrl =
    "https://res.cloudinary.com/tog-cloud/image/upload/v1740000000/site-inspections/survey123/8dd1f2c0-59db-4eb6-a3ad-e4d7cc71dcba.webp";
  assert.equal(isCloudinaryUrl(imageUrl), true);
  assert.equal(
    getCloudinaryImagePublicId(imageUrl, "tog-cloud"),
    "site-inspections/survey123/8dd1f2c0-59db-4eb6-a3ad-e4d7cc71dcba",
  );
});

test("Cloudinary deletion refuses URLs from another account or non-image paths", () => {
  assert.throws(() =>
    getCloudinaryImagePublicId(
      "https://res.cloudinary.com/other-cloud/image/upload/folder/image.jpg",
      "tog-cloud",
    ),
  );
  assert.throws(() =>
    getCloudinaryImagePublicId(
      "https://example.com/tog-cloud/image/upload/folder/image.jpg",
      "tog-cloud",
    ),
  );
});
