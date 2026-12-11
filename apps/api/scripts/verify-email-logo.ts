import { buildEmailLogoAttachment, EMAIL_LOGO_CID } from "../src/services/notification.service";

const att = buildEmailLogoAttachment();
if (!att) {
  console.error("FAIL: logo attachment not found");
  process.exit(1);
}
console.log("cid:", att.inlineContentId, "| expected:", EMAIL_LOGO_CID);
console.log("filename:", att.filename, "| contentType:", att.contentType, "| bytes:", att.content.length);
if (att.inlineContentId !== EMAIL_LOGO_CID) process.exit(1);
console.log("OK");
