import { validateContainerNumber } from '../shared/iso6346';
import type {
  EdifactParsedContainer,
  EdifactParseResponse,
} from '../shared/types';
import { SEED_CONTAINER_NOS } from './seedData';

const ISO_EQUIPMENT_SIZE_MAP: Record<string, string> = {
  '22G1': '20GP',
  '20G1': '20GP',
  '42G1': '40GP',
  '45G1': '40HC',
  '45R1': '40RH (Reefer)',
  '22R1': '20RF (Reefer)',
  '42U1': '40OT',
};

export const SAMPLE_EDIFACT_MESSAGES: Record<
  'COPRAR' | 'BAPLIE' | 'CODECO',
  string
> = {
  COPRAR: [
    "UNB+UNOA:2+MAEU:ZZZ+VNSGNCL:ZZZ+261202:0615+ICR90481'",
    "UNH+1+COPRAR:D:95B:UN:ITG13'",
    "BGM+43+COPRAR-CL-20261202+9'",
    "TDT+20+648S+1++MAEU:172:20+++9V7412:103::MAERSK SAIGON'",
    "LOC+11+VNSGN:139:6:TAN CANG CAT LAI'",
    "DTM+132:202612020600:203'",
    "NAD+CA+MAEU:172:20'",
    `EQD+CN+${SEED_CONTAINER_NOS.MAERSK_CONFIRMED}+45G1:102:5++2+5'`,
    "RFF+BM:MAEU26904182'",
    "LOC+147+B040282::5'",
    "MEA+AAE+G+KGM:24850'",
    `EQD+CN+${SEED_CONTAINER_NOS.MSC_FRESH_INGEST}+42G1:102:5++2+5'`,
    "RFF+BM:MEDU77412095'",
    "LOC+147+A020412::5'",
    "MEA+AAE+G+KGM:19400'",
    "CNT+16:2'",
    "UNT+16+1'",
    "UNZ+1+ICR90481'",
  ].join('\n'),
  BAPLIE: [
    "UNB+UNOA:2+ONEU:ZZZ+VNSGNCL:ZZZ+261202:0530+BPL77210'",
    "UNH+1+BAPLIE:D:95B:UN:SMDG20'",
    "BGM++BAPLIE-ONE-612E+9'",
    "TDT+20+612E+1++ONEU:172:20+++3FQA8:103::ONE HARBOUR'",
    "LOC+11+VNSGN:139:6'",
    "LOC+147+0220484::5'",
    `EQD+CN+${SEED_CONTAINER_NOS.ONE_READY_TO_BOOK}+45G1:102:5+++5'`,
    "RFF+BM:ONEYSGN049281'",
    "MEA+WT++KGM:26100'",
    "UNT+9+1'",
    "UNZ+1+BPL77210'",
  ].join('\n'),
  CODECO: [
    "UNB+UNOA:2+VNSGNCL:ZZZ+CMAU:ZZZ+261202:0810+CDC55109'",
    "UNH+1+CODECO:D:95B:UN:ITG14'",
    "BGM+36+GATEOUT-CL-8821+9'",
    "TDT+20+088W+1++CMAU:172:20+++FNSB2:103::CMA CGM MEKONG'",
    "NAD+CF+CMAU:172:20'",
    `EQD+CN+${SEED_CONTAINER_NOS.TCNU_CLOSED_EIR}+45G1:102:5++3+5'`,
    "RFF+BM:CMDUVNSGN9102'",
    "DTM+7:202612020808:203'",
    "TDT+1++3+++++51C88924:146'",
    "UNT+9+1'",
    "UNZ+1+CDC55109'",
  ].join('\n'),
};

export function parseEdifactMessage(rawEdifact: string): EdifactParseResponse {
  const cleaned = (rawEdifact ?? '').trim();
  if (!cleaned) {
    return {
      valid: false,
      messageType: 'UNKNOWN',
      sender: '',
      recipient: '',
      interchangeRef: '',
      vesselName: '',
      voyageNo: '',
      callSign: '',
      portOfDischarge: 'VNSGN (Cat Lai)',
      containers: [],
      canonicalJson: {},
      segmentCount: 0,
      warnings: ['Empty UN/EDIFACT payload provided.'],
    };
  }

  // Split by UN/EDIFACT segment terminator `'` (or line breaks if omitted)
  const rawSegments = cleaned
    .split(/'|\r?\n/)
    .map((seg) => seg.trim())
    .filter((seg) => seg.length > 0);

  let messageType: EdifactParseResponse['messageType'] = 'UNKNOWN';
  let sender = 'UNKNOWN_LINE';
  let recipient = 'VNSGN-CATLAI';
  let interchangeRef = 'UNB-LOCAL';
  let vesselName = 'UNKNOWN VESSEL';
  let voyageNo = 'N/A';
  let callSign = 'N/A';
  let portOfDischarge = 'VNSGN';
  let pendingStowageLoc = '';
  const warnings: string[] = [];
  const containers: EdifactParsedContainer[] = [];

  let currentContainer: EdifactParsedContainer | null = null;

  for (const segment of rawSegments) {
    const elements = segment.split('+');
    const tag = elements[0]?.toUpperCase();

    switch (tag) {
      case 'UNB': {
        sender = elements[2]?.split(':')[0] || sender;
        recipient = elements[3]?.split(':')[0] || recipient;
        interchangeRef = elements[5] || interchangeRef;
        break;
      }
      case 'UNH': {
        const msgHeader = elements[2]?.split(':')[0]?.toUpperCase();
        if (
          msgHeader === 'COPRAR' ||
          msgHeader === 'BAPLIE' ||
          msgHeader === 'CODECO'
        ) {
          messageType = msgHeader;
        }
        break;
      }
      case 'TDT': {
        const stageQualifier = elements[1];
        if (stageQualifier === '20') {
          voyageNo = elements[2] || voyageNo;
          const vesselComp = elements[8]?.split(':') ?? [];
          callSign = vesselComp[0] || callSign;
          vesselName = vesselComp[3] || vesselComp[0] || vesselName;
        }
        break;
      }
      case 'LOC': {
        const locQual = elements[1];
        const locVal = elements[2]?.split(':')[0] ?? '';
        if (locQual === '11' || locQual === '9') {
          portOfDischarge = locVal || portOfDischarge;
        } else if (locQual === '147' || locQual === '14') {
          if (currentContainer && !currentContainer.yardOrStowageLoc) {
            currentContainer.yardOrStowageLoc = locVal;
          } else {
            pendingStowageLoc = locVal;
          }
        }
        break;
      }
      case 'EQD': {
        const equipQual = elements[1];
        if (equipQual === 'CN') {
          const rawCno = elements[2] ?? '';
          const isoRes = validateContainerNumber(rawCno);
          const isoSizeCode = elements[3]?.split(':')[0] ?? '45G1';
          const mappedSize = ISO_EQUIPMENT_SIZE_MAP[isoSizeCode] ?? isoSizeCode;
          const fullEmptyCode = elements[6];
          const status =
            fullEmptyCode === '4'
              ? 'EMPTY'
              : messageType === 'CODECO'
              ? 'GATE_EVENT'
              : 'FULL_LADEN';

          if (!isoRes.valid) {
            warnings.push(
              `Container ${isoRes.normalized || rawCno}: ${
                isoRes.errorEn ?? 'Invalid ISO 6346 check digit'
              }`
            );
          }

          currentContainer = {
            containerNo: isoRes.normalized || rawCno,
            isoValid: isoRes.valid,
            expectedCheckDigit: isoRes.expectedCheckDigit,
            sizeType: mappedSize,
            blNo: 'PENDING-BL',
            grossWeightKg: null,
            yardOrStowageLoc: pendingStowageLoc || 'B4-RTG02',
            status,
          };
          pendingStowageLoc = '';
          containers.push(currentContainer);
        }
        break;
      }
      case 'RFF': {
        const rffParts = elements[1]?.split(':') ?? [];
        if (
          currentContainer &&
          (rffParts[0] === 'BM' || rffParts[0] === 'BN') &&
          rffParts[1]
        ) {
          currentContainer.blNo = rffParts[1];
        }
        break;
      }
      case 'MEA': {
        // Supports MEA+AAE+G+KGM:24850 and MEA+WT++KGM:26100
        const weightPart =
          elements.find((el) => el.toUpperCase().startsWith('KGM:')) ?? '';
        if (currentContainer && weightPart) {
          const parsedKg = Number.parseFloat(weightPart.split(':')[1] ?? '');
          if (!Number.isNaN(parsedKg)) {
            currentContainer.grossWeightKg = parsedKg;
          }
        }
        break;
      }
      default:
        break;
    }
  }

  if (containers.length === 0) {
    warnings.push(
      'No EQD+CN container segments detected in UN/EDIFACT message.'
    );
  }

  const allIsoValid =
    containers.length > 0 && containers.every((c) => c.isoValid);

  const canonicalJson = {
    standard: 'UN/EDIFACT D.95B -> Cloud PCS Canonical Event v4.0',
    terminalCode: 'VNSGN-CATLAI',
    interchange: {
      messageType,
      sender,
      recipient,
      interchangeRef,
    },
    voyage: {
      vesselName,
      voyageNo,
      callSign,
      portOfDischarge,
    },
    singleEntryContainers: containers,
    iso6346GatekeeperPassed: allIsoValid,
  };

  return {
    valid: allIsoValid && messageType !== 'UNKNOWN',
    messageType,
    sender,
    recipient,
    interchangeRef,
    vesselName,
    voyageNo,
    callSign,
    portOfDischarge,
    containers,
    canonicalJson,
    segmentCount: rawSegments.length,
    warnings,
  };
}
