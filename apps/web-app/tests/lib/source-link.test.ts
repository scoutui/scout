import { describe, expect, it } from "vitest";
import { parseGitRemote } from "@scoutui/scan-format/git-remote";
import { compareCommitsUrl } from "@/lib/source-link";

describe("the link comparing two commits", () => {
  it.each([
    ["git@github.com:acme/web.git", "https://github.com/acme/web/compare/old...new"],
    ["https://git.acme.example/acme/web.git", "https://git.acme.example/acme/web/compare/old...new"],
    ["git@gitlab.com:acme/web.git", "https://gitlab.com/acme/web/-/compare/old...new"],
    ["git@bitbucket.org:acme/web.git", "https://bitbucket.org/acme/web/branches/compare/new%0Dold"],
    [null, null],
  ])("for the remote %s is %s", (remote, expected) => {
    expect(compareCommitsUrl(parseGitRemote(remote), "old", "new")).toBe(expected);
  });
});
