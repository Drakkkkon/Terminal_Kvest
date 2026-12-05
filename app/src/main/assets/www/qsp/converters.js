const QSP_STRSDELIM = "\r\n";
const QSP_GAMEID = "QSPGAME";
const CP1251ToUnicodeTable = [
	1026,
	1027,
	8218,
	1107,
	8222,
	8230,
	8224,
	8225,
	8364,
	8240,
	1033,
	8249,
	1034,
	1036,
	1035,
	1039,
	1106,
	8216,
	8217,
	8220,
	8221,
	8226,
	8211,
	8212,
	32,
	8482,
	1113,
	8250,
	1114,
	1116,
	1115,
	1119,
	160,
	1038,
	1118,
	1032,
	164,
	1168,
	166,
	167,
	1025,
	169,
	1028,
	171,
	172,
	173,
	174,
	1031,
	176,
	177,
	1030,
	1110,
	1169,
	181,
	182,
	183,
	1105,
	8470,
	1108,
	187,
	1112,
	1029,
	1109,
	1111,
	1040,
	1041,
	1042,
	1043,
	1044,
	1045,
	1046,
	1047,
	1048,
	1049,
	1050,
	1051,
	1052,
	1053,
	1054,
	1055,
	1056,
	1057,
	1058,
	1059,
	1060,
	1061,
	1062,
	1063,
	1064,
	1065,
	1066,
	1067,
	1068,
	1069,
	1070,
	1071,
	1072,
	1073,
	1074,
	1075,
	1076,
	1077,
	1078,
	1079,
	1080,
	1081,
	1082,
	1083,
	1084,
	1085,
	1086,
	1087,
	1088,
	1089,
	1090,
	1091,
	1092,
	1093,
	1094,
	1095,
	1096,
	1097,
	1098,
	1099,
	1100,
	1101,
	1102,
	1103
];
function convertCP1251(char) {
	return String.fromCharCode(char >= 128 ? CP1251ToUnicodeTable[char - 128] : char);
}
var QspByteStream = class {
	cursor = 0;
	content;
	view;
	isUnicode;
	constructor(fromBuffer) {
		this.content = fromBuffer ?? /* @__PURE__ */ new ArrayBuffer(256);
		this.view = new DataView(this.content);
		this.isUnicode = this.view.getUint8(1) === 0;
	}
	ensureSize(size) {
		if (this.content.byteLength >= size) return;
		const newLength = this.content.byteLength * 2;
		const buffer = new ArrayBuffer(newLength);
		new Uint8Array(buffer).set(new Uint8Array(this.content));
		this.content = buffer;
		this.view = new DataView(this.content);
	}
	finalize() {
		this.content = this.content.slice(0, this.cursor);
		return this.content;
	}
	get eof() {
		return this.cursor >= this.content.byteLength;
	}
	read() {
		const position = this.cursor;
		this.cursor += this.isUnicode ? Uint16Array.BYTES_PER_ELEMENT : Uint8Array.BYTES_PER_ELEMENT;
		return this.isUnicode ? this.view.getUint16(position, true) : this.view.getUint8(position);
	}
	readLine(shouldDecode = true) {
		const chars = [];
		while (!this.eof) {
			const char = this.read();
			if (char === 13) {
				this.read();
				break;
			}
			if (shouldDecode) chars.push(char === -5 ? 5 : char + 5);
			else chars.push(char);
		}
		return this.isUnicode ? chars.map((char) => String.fromCharCode(char)).join("") : chars.map(convertCP1251).join("");
	}
	write(value) {
		this.ensureSize(this.cursor + Int16Array.BYTES_PER_ELEMENT);
		const position = this.cursor;
		this.cursor += Int16Array.BYTES_PER_ELEMENT;
		this.view.setUint16(position, value, true);
	}
	writeString(input, shouldEncode = true) {
		const charCodes = input.split("").map((char) => char.charCodeAt(0));
		for (const point of charCodes.values()) if (shouldEncode) this.write(point === 5 ? -5 : point - 5);
		else this.write(point);
	}
	writeLine(input, shouldEncode = true) {
		if (input) this.writeString(input, shouldEncode);
		this.writeString(QSP_STRSDELIM, false);
	}
	seek(offset) {
		this.cursor = offset;
	}
};
//#endregion
//#region src/readers/qsp.ts
function readNewFormat(stream) {
	stream.readLine(false);
	stream.readLine();
	const locCount = parseInt(stream.readLine());
	const locations = [];
	for (let i = 0; i < locCount; i++) {
		const name = stream.readLine();
		let description = stream.readLine().split(/\r?\n/);
		if (description.length === 1 && description[0] === "") description = [];
		const code = stream.readLine().split(/\r?\n/);
		const actsCount = parseInt(stream.readLine());
		const actions = [];
		for (let j = 0; j < actsCount; ++j) {
			const image = stream.readLine();
			const actionName = stream.readLine();
			const actionCode = stream.readLine().split(/\r?\n/);
			actions.push({
				image,
				name: actionName,
				code: actionCode
			});
		}
		locations.push({
			name,
			description,
			code,
			actions
		});
	}
	return locations;
}
function readOldFormat(stream) {
	stream.seek(0);
	const locCount = parseInt(stream.readLine(false));
	stream.readLine();
	stream.readLine(false);
	for (let i = 0; i < 27; i++) stream.readLine();
	const locations = [];
	const actsCount = 20;
	for (let i = 0; i < locCount; i++) {
		const name = stream.readLine();
		const description = stream.readLine().split(/\r?\n/);
		const code = stream.readLine().split(/\r?\n/);
		const actions = [];
		for (let j = 0; j < actsCount; ++j) {
			const actionName = stream.readLine();
			const actionCode = stream.readLine().split(/\r?\n/);
			if (actionName) actions.push({
				name: actionName,
				code: actionCode
			});
		}
		locations.push({
			name,
			description,
			code,
			actions
		});
	}
	return locations;
}
function readQsp(buffer) {
	const stream = new QspByteStream(buffer);
	if (stream.readLine(false) === "QSPGAME") return readNewFormat(stream);
	return readOldFormat(stream);
}
//#endregion
//#region src/readers/qsps.ts
const QSP_STARTLOC = "#";
const QSP_ENDLOC = "-";
const QSP_QUOTES = ["'", "\""];
const QSP_LCURLY = "{";
const QSP_RCURLY = "}";
function readQsps(content) {
	const locations = [];
	let isInLoc = false;
	let curLoc = null;
	let locCode = [];
	const lines = content.split(/\r?\n/);
	let quote = "";
	let quotesCount = 0;
	for (const line of lines) if (isInLoc) {
		if (!quote && !quotesCount) {
			if (line.startsWith(QSP_ENDLOC)) {
				isInLoc = false;
				if (curLoc) {
					curLoc.code = locCode;
					locCode = [];
					locations.push(curLoc);
					curLoc = null;
				}
				continue;
			}
		}
		locCode.push(line);
		const chars = line.split("");
		for (let i = 0; i < chars.length; ++i) {
			const char = chars[i];
			if (quote) {
				if (char == quote) {
					if (chars[i + 1] == quote) i++;
					else quote = "";
				}
			} else if (char == QSP_LCURLY) ++quotesCount;
			else if (char == QSP_RCURLY) {
				if (quotesCount) --quotesCount;
			} else if (QSP_QUOTES.includes(char)) quote = char;
		}
	} else if (line.startsWith(QSP_STARTLOC)) {
		isInLoc = true;
		curLoc = {
			name: line.slice(1).trim(),
			description: [],
			code: [],
			actions: []
		};
	}
	if (isInLoc && curLoc) {
		curLoc.code = locCode;
		locations.push(curLoc);
	}
	return locations;
}
//#endregion
//#region src/version.ts
const VERSION = "2.0.0";
//#endregion
//#region src/writers/qsp.ts
function writeQsp(locations) {
	const stream = new QspByteStream();
	stream.writeLine(QSP_GAMEID, false);
	stream.writeLine(`@qsp/converters ${VERSION}`, false);
	stream.writeLine("No");
	stream.writeLine(String(locations.length));
	for (const location of locations) {
		stream.writeLine(location.name);
		stream.writeLine(location.description.join("\r\n"));
		stream.writeLine(location.code.join("\r\n"));
		stream.writeLine(String(location.actions.length));
		for (const action of location.actions) {
			stream.writeLine(action.image ?? "");
			stream.writeLine(action.name);
			stream.writeLine(action.code.join("\r\n"));
		}
	}
	return stream.finalize();
}
//#endregion
//#region src/writers/qsps.ts
function escapeQspString(input) {
	return input.replace(/'/g, "''");
}
function convertDescription(lines, linebreak) {
	return lines.map((line, index) => `${index === lines.length - 1 ? "*p" : "*pl"} '${escapeQspString(line)}'${linebreak}`).join("");
}
function convertAction(action, linebreak) {
	return `act '${escapeQspString(action.name)}'${action.image ? `, '${escapeQspString(action.image)}'` : ""}:${linebreak}${action.code.map((line) => `  ${line}${linebreak}`).join("")}end`;
}
function convertActions(actions, linebreak) {
	if (!actions.length) return "";
	return actions.map((action) => convertAction(action, linebreak)).join(linebreak) + linebreak;
}
function convertLocation(location, linebreak) {
	const description = convertDescription(location.description, linebreak);
	const code = location.code.length ? location.code.join(linebreak) + linebreak : "";
	const actions = convertActions(location.actions, linebreak);
	return `# ${location.name}${linebreak}${description}${actions}${code}--- ${location.name} ---------------------------------${linebreak}`;
}
function writeQsps(locations, linebreak = "\n") {
	return locations.map((location) => convertLocation(location, linebreak)).join(linebreak);
}
//#endregion
export { readQsp, readQsps, writeQsp, writeQsps };

//# sourceMappingURL=index.js.map