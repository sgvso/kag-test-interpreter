import * as kag from "kag-parser/src/index.ts";

type CommandCall = { commandNames: string[] };

class AliasMap<T> {
  aliasMap: Map<string, number> = new Map();
  list: T[] = [];

  constructor(elements: Array<[string[], T]>) {
    for (const el of elements) {
      const index = this.list.push(el[1]) - 1;
      for (const alias of el[0])
        this.aliasMap.set(alias, index);
    }
  }

  keys() {
    return this.aliasMap.keys();
  }

  get(key: string) {
    return this.list[this.aliasMap.get(key) ?? this.aliasMap.get("*") ?? -1];
  }

  getInternalIndex(key: string) {
    return this.aliasMap.get(key);
  }
}

const rawScenario = await kag.parseFile("data/scenario_en/SG1-1a.txt");

function isCommand(it: kag.Line) {
  return typeof it === "object" && "names" in it;
}

function isMacro(it: kag.Line) {
  return typeof it === "object" && "name" in it;
}

const globalFieldMap = new Map<string, number>(); //f.name
const staticFieldMap = new Map<string, number>(); // Get sets once either at startup or when you finish the game
const scopedFieldMap = new Map<string, number>(); //tf.name, gets reset after gotos ?
const rawCommandList: [string[], kag.Command][] = rawScenario.filter(isCommand).map(it => [it.names, it]);
const commands = new AliasMap(rawCommandList);
const cleanedScenario = rawScenario.filter(it => !isCommand(it)) as Exclude<kag.Line, kag.Command>[];

function processMacro(line: kag.Macro) {
  if (process.env["KAG_DEBUG"] !== undefined)
    console.log("@%s", line.name, line.arguments ?? "");
  switch (line.name as kag.Macros) {
    case "set": {
      const rawName = line.arguments!["name"]!;
      const category = rawName[0];
      const fieldName = rawName.substring(2);
      const value = Number(line.arguments!["value"]!);
      //Source: data/main/flagedit.ini (contains the list of every flags)
      switch (category) {
        case "f":
          //WARN: Those should be saved in a file?
          globalFieldMap.set(fieldName, value);
          break;
        case "tf":
          scopedFieldMap.set(fieldName, value);
          break;
        case "sf":
          //WARN: The only field that should be saved in a file is "sf.clearFlag"
          staticFieldMap.set(fieldName, value);
          break;
      }
      break;
    }
  }
}

function runScope(scope: kag.Line[], globalScope = false) {
  for (let i = 0; i < scope.length; i++) {
    const line = scope[i];
    if (line === undefined) continue;
    if (!isMacro(line)) {
      console.log(line);
      if (Bun.env["SG_SPEEDUP"] === undefined) Bun.sleepSync(500);
      continue;
    }
    if (line.name !== "input") {
      processMacro(line);
      continue;
    }
    let command: kag.Command | undefined;
    while (command === undefined) {
      const input = prompt("> ");
      if (input === null) continue;
      if (input === "/list") {
        console.log(rawCommandList.map(it => it[0]));
        continue;
      }
      command = commands.get(input);
      if (command === undefined) {
        console.warn("UNKNOWN COMMAND ??");
      }
    }
    console.log();
    runScope(command.inner);
  }
}

runScope(cleanedScenario, true);
