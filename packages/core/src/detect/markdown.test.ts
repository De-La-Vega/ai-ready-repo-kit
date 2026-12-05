import { describe, expect, it } from "vitest";

import { codePlaceholder, parseMarkdown } from "./markdown.js";

const headings = (text: string) =>
  parseMarkdown(text).sections.map(({ heading }) => [heading.level, heading.text]);

describe("parseMarkdown headings", () => {
  it("reads ATX headings of levels 1 to 6", () => {
    const text = ["# One", "## Two", "### Three", "#### Four", "##### Five", "###### Six"].join(
      "\n",
    );

    expect(headings(text)).toEqual([
      [1, "One"],
      [2, "Two"],
      [3, "Three"],
      [4, "Four"],
      [5, "Five"],
      [6, "Six"],
    ]);
  });

  it("ignores seven hashes, a missing space, and four spaces of indentation", () => {
    expect(headings("####### Seven\n#hashtag\n    # Indented")).toEqual([]);
  });

  it("accepts up to three spaces of indentation and trims the text", () => {
    expect(headings("   ##   Commands   ")).toEqual([[2, "Commands"]]);
  });

  it("removes a closing sequence of hashes", () => {
    expect(headings("## Commands ##\n# C# #\n### ###")).toEqual([
      [2, "Commands"],
      [1, "C#"],
      [3, ""],
    ]);
  });

  it("reads an empty heading", () => {
    expect(headings("#")).toEqual([[1, ""]]);
  });

  it("keeps inline code in the heading text", () => {
    expect(headings("## The `pnpm` scripts")).toEqual([[2, "The `pnpm` scripts"]]);
  });

  it("reads a heading on the first line after a byte order mark", () => {
    expect(headings("\uFEFF# Overview\ntext")).toEqual([[1, "Overview"]]);
  });

  it("checks the heading marker before removing comments", () => {
    expect(headings("##<!-- c --> Commands\n#<!-- -->\n##  Spaced <!-- c -->")).toEqual([
      [2, "Spaced"],
    ]);
  });

  it("does not read a heading on a line that starts or continues an HTML comment", () => {
    expect(headings("<!-- note --> # Hidden\n<!--\n--> # Also hidden\n# Shown")).toEqual([
      [1, "Shown"],
    ]);
  });

  it("accepts Windows and old Mac line endings", () => {
    expect(headings("# One\r\ntext\r## Two\rtext")).toEqual([
      [1, "One"],
      [2, "Two"],
    ]);
  });
});

describe("parseMarkdown fenced code", () => {
  it("ignores headings inside backtick and tilde fences", () => {
    const text = ["```sh", "# install", "```", "~~~", "# comment", "~~~", "# Real"].join("\n");

    expect(headings(text)).toEqual([[1, "Real"]]);
  });

  it("collects fenced lines as code", () => {
    const text = ["```bash", "$ pnpm build", "pnpm test", "```"].join("\n");

    expect(parseMarkdown(text).code).toEqual(["$ pnpm build", "pnpm test"]);
  });

  it("closes a fence only with the same character and at least the same length", () => {
    const text = ["````", "```", "~~~~", "# inside", "````", "# outside"].join("\n");

    const document = parseMarkdown(text);

    expect(document.code).toEqual(["```", "~~~~", "# inside"]);
    expect(headings(text)).toEqual([[1, "outside"]]);
  });

  it("does not treat a closing fence with an info string as a close", () => {
    const text = ["```", "``` sh", "# inside", "```", "# outside"].join("\n");

    expect(headings(text)).toEqual([[1, "outside"]]);
  });

  it("does not open a backtick fence whose info string contains a backtick", () => {
    expect(parseMarkdown("``` a`b\n# Heading").sections).toHaveLength(1);
  });

  it("runs an unclosed fence to the end of the document", () => {
    const document = parseMarkdown("```\n# not a heading\npnpm build");

    expect(document.sections).toEqual([]);
    expect(document.code).toEqual(["# not a heading", "pnpm build"]);
  });

  it("recognizes fences indented inside list items", () => {
    const text = ["- step", "    - nested", "", "      ```", "      @docs/x.md", "      ```"].join(
      "\n",
    );

    const document = parseMarkdown(text);

    expect(document.code).toEqual(["      @docs/x.md"]);
    expect(document.prose.join("\n")).not.toContain("@docs/x.md");
  });

  it.each([
    ["- ```", "  ```"],
    ["* ```sh", "  ```"],
    ["+ ~~~", "  ~~~"],
    ["1. ```", "   ```"],
    ["2) ```", "   ```"],
    ["- 1. ```", "     ```"],
  ])("recognizes a fence that starts on the list-marker line %j", (opening, closing) => {
    const content = `${closing.replace(/[`~]+$/, "")}@example.md`;
    const text = [opening, content, closing, "", "# Overview", "Description"].join("\n");

    const document = parseMarkdown(text);

    expect(document.code).toEqual([content]);
    expect(document.sections).toEqual([
      { heading: { level: 1, text: "Overview" }, hasContent: true },
    ]);
  });

  it("ends an unclosed fence in a list item where the item ends", () => {
    const text = ["- ```sh", "  echo example", "", "# Overview", "Description", "@real.md"].join(
      "\n",
    );

    const document = parseMarkdown(text);

    expect(document.code).toEqual(["  echo example", ""]);
    expect(document.sections).toEqual([
      { heading: { level: 1, text: "Overview" }, hasContent: true },
    ]);
    expect(document.prose).toContain("@real.md");
  });

  it("keeps lines indented to the list item's content inside its fence", () => {
    const text = ["1. ```", "   # not a heading", "", "   still code", "   ```", "# Shown"].join(
      "\n",
    );

    const document = parseMarkdown(text);

    expect(document.code).toEqual(["   # not a heading", "", "   still code"]);
    expect(headings(text)).toEqual([[1, "Shown"]]);
  });

  it("counts a tab as indentation to the next tab stop in a list item", () => {
    expect(parseMarkdown("-\t```\n\t# code\n```").sections).toEqual([]);
  });

  it("still runs an unclosed fence outside a list to the end of the document", () => {
    expect(parseMarkdown("```\ncode\n# not a heading").sections).toEqual([]);
  });

  it("does not treat a list item with inline code as a fence", () => {
    expect(parseMarkdown("- ```a``` b\n# Shown").sections).toHaveLength(1);
  });

  it("opens a fence after a byte order mark", () => {
    expect(parseMarkdown("\uFEFF```\n# inside\n```").sections).toEqual([]);
  });

  it("leaves fenced lines out of prose", () => {
    expect(parseMarkdown("before\n```\n@inside.md\n```\nafter").prose).toEqual(["before", "after"]);
  });
});

describe("parseMarkdown inline code", () => {
  it("collects inline code spans and replaces them with a placeholder in prose", () => {
    const document = parseMarkdown("Run `pnpm build` then `pnpm test`.");

    expect(document.code).toEqual(["pnpm build", "pnpm test"]);
    expect(document.prose).toEqual([`Run ${codePlaceholder} then ${codePlaceholder}.`]);
  });

  it("matches runs of the same length and strips one padding space", () => {
    const document = parseMarkdown("Use `` a ` b `` here");

    expect(document.code).toEqual(["a ` b"]);
  });

  it("keeps a code span that is only spaces", () => {
    expect(parseMarkdown("x `  ` y").code).toEqual(["  "]);
  });

  it("collects more code spans on one line than the runtime's argument limit", () => {
    const spans = 200_000;

    expect(parseMarkdown("`a` ".repeat(spans)).code).toHaveLength(spans);
  });

  it("treats an unmatched backtick as text", () => {
    const document = parseMarkdown("a ` b `` c");

    expect(document.code).toEqual([]);
    expect(document.prose).toEqual(["a ` b `` c"]);
  });

  it("does not open a code span at an escaped backtick", () => {
    const document = parseMarkdown("a \\`b` c");

    expect(document.code).toEqual([]);
    expect(document.prose).toEqual(["a \\`b` c"]);
  });
});

describe("parseMarkdown HTML comments", () => {
  it("removes a comment on one line from prose", () => {
    expect(parseMarkdown("a <!-- @hidden.md --> b").prose).toEqual(["a  b"]);
  });

  it("ignores headings and code inside a comment over several lines", () => {
    const text = ["<!--", "# Hidden", "`pnpm build`", "```", "-->", "# Shown"].join("\n");

    const document = parseMarkdown(text);

    expect(headings(text)).toEqual([[1, "Shown"]]);
    expect(document.code).toEqual([]);
  });

  it.each(["<!-->", "<!--->"])("closes the short comment %s on the same line", (comment) => {
    const document = parseMarkdown(`${comment} note\n# Overview\ncontent`);

    expect(document.isEmpty).toBe(false);
    expect(document.prose[0]).toBe(" note");
    expect(document.sections).toEqual([
      { heading: { level: 1, text: "Overview" }, hasContent: true },
    ]);
  });

  it("keeps text after the end of a comment", () => {
    expect(parseMarkdown("<!--\nhidden --> shown").prose).toEqual(["", " shown"]);
  });

  it("does not start a comment inside inline code", () => {
    const document = parseMarkdown("`<!--` text");

    expect(document.code).toEqual(["<!--"]);
    expect(document.prose).toEqual([`${codePlaceholder} text`]);
  });

  it("does not start a comment inside fenced code", () => {
    expect(headings("```\n<!--\n```\n# Shown")).toEqual([[1, "Shown"]]);
  });
});

describe("parseMarkdown sections", () => {
  it("runs a section to the next heading of the same or a higher level", () => {
    const text = ["# Project", "## Commands", "", "## Structure", "src/", "# Next"].join("\n");

    expect(parseMarkdown(text).sections.map((section) => section.hasContent)).toEqual([
      true,
      false,
      true,
      false,
    ]);
  });

  it("counts content of nested sections but not the nested headings", () => {
    const withText = parseMarkdown("# Docs\n## Overview\nText");
    const onlyHeadings = parseMarkdown("# Docs\n## Overview\n### More");

    expect(withText.sections[0]?.hasContent).toBe(true);
    expect(onlyHeadings.sections.map((section) => section.hasContent)).toEqual([
      false,
      false,
      false,
    ]);
  });

  it("counts fenced code as content but not empty fences or blank lines", () => {
    const withCode = parseMarkdown("## Commands\n```\npnpm build\n```");
    const emptyFence = parseMarkdown("## Commands\n```\n\n```\n   ");

    expect(withCode.sections[0]?.hasContent).toBe(true);
    expect(emptyFence.sections[0]?.hasContent).toBe(false);
  });

  it("parses many headings in linear time", () => {
    const document = parseMarkdown("#\n".repeat(200_000));

    expect(document.sections).toHaveLength(200_000);
  });

  it("does not count a comment as content", () => {
    expect(parseMarkdown("## Commands\n<!-- todo -->").sections[0]?.hasContent).toBe(false);
  });
});

describe("parseMarkdown isEmpty", () => {
  it.each(["", "   \n\t\n", "<!-- only a comment -->", "<!--\nmany\nlines\n-->\n\n"])(
    "is empty for %j",
    (text) => {
      expect(parseMarkdown(text).isEmpty).toBe(true);
    },
  );

  it.each(["text", "# Heading", "```\n```", "<!-- note --> text", "@AGENTS.md"])(
    "is not empty for %j",
    (text) => {
      expect(parseMarkdown(text).isEmpty).toBe(false);
    },
  );
});
