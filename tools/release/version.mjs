// Dependency-free so the workflow can decide whether to publish before npm ci.
export function releaseVersion(value) {
  if (
    !/^\d+\.\d+\.\d+(?:-[0-9A-Za-z]+(?:[.-][0-9A-Za-z]+)*)?$/.test(value ?? "")
  ) {
    throw new Error(
      "Release version must be X.Y.Z with an optional prerelease suffix (without v).",
    );
  }
  return value;
}

// Public publication stays deliberate; only named previews are automatic.
export function isAutomaticPrerelease(version) {
  return /^\d+\.\d+\.\d+-(?:v14\.)?(alpha|beta|rc)\.\d+$/.test(version);
}

export function isPublicRelease(version) {
  return /^\d+\.\d+\.\d+(?:-v14\.release\.\d+)?$/.test(version);
}
