function isDisguisedImageHeader(bytes: Uint8Array): boolean {
  if (bytes.byteLength < 8) return false;
  // PNG: 89 50 4E 47
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return true;
  }
  // GIF: 47 49 46 38
  if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38) {
    return true;
  }
  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return true;
  }
  // BMP: 42 4D
  if (bytes[0] === 0x42 && bytes[1] === 0x4d) {
    return true;
  }
  return false;
}

export function stripDisguisedTsHeader(bytes: Uint8Array): {
  data: Uint8Array;
  strippedBytes: number;
} {
  if (bytes.byteLength === 0 || bytes[0] === 0x47) {
    return { data: bytes, strippedBytes: 0 };
  }

  if (!isDisguisedImageHeader(bytes)) {
    return { data: bytes, strippedBytes: 0 };
  }

  const maxScan = Math.min(8192, bytes.byteLength - 376);
  for (let i = 1; i < maxScan; i++) {
    if (bytes[i] === 0x47 && bytes[i + 188] === 0x47 && bytes[i + 376] === 0x47) {
      return { data: bytes.subarray(i), strippedBytes: i };
    }
  }

  return { data: bytes, strippedBytes: 0 };
}
