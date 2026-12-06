// Raw `sure-mime` → JSON for the differential parity harness.
//
// This is a dev-only binary: it keeps `sure-mime` a raw parser (no model
// dependency) while letting the model compare the Rust and AssemblyScript
// parsers over the shared corpus. It emits part metadata, decoded body bytes
// per part, attachment metadata, and the parsed headers/addresses.

use std::io::Read;

use sure_mime::{
    decode_encoded_words, parse_address_list, AddressList, DispositionKind, Event, Limits,
    MessageParser,
};

struct Part {
    path: String,
    content_type: Option<String>,
    charset: Option<String>,
    disposition: Option<String>,
    filename: Option<String>,
    content_id: Option<String>,
    is_attachment: bool,
    is_multipart: bool,
    depth: usize,
}

struct Attachment {
    path: String,
    filename: Option<String>,
    content_type: Option<String>,
    disposition: Option<String>,
    content_id: Option<String>,
    size: u64,
}

fn esc(value: &str) -> String {
    let mut out = String::with_capacity(value.len() + 2);
    out.push('"');
    for character in value.chars() {
        match character {
            '"' => out.push_str("\\\""),
            '\\' => out.push_str("\\\\"),
            '\n' => out.push_str("\\n"),
            '\r' => out.push_str("\\r"),
            '\t' => out.push_str("\\t"),
            character if (character as u32) < 0x20 => {
                out.push_str(&format!("\\u{:04x}", character as u32));
            }
            character => out.push(character),
        }
    }
    out.push('"');
    out
}

fn nullable(value: &Option<String>) -> String {
    value.as_deref().map(esc).unwrap_or_else(|| "null".to_string())
}

fn hex(bytes: &[u8]) -> String {
    const DIGITS: &[u8; 16] = b"0123456789abcdef";
    let mut out = String::with_capacity(bytes.len() * 2);
    for byte in bytes {
        out.push(DIGITS[(byte >> 4) as usize] as char);
        out.push(DIGITS[(byte & 0x0f) as usize] as char);
    }
    out
}

fn path_string(path: sure_mime::PartPath) -> String {
    if path.is_root() {
        String::new()
    } else {
        path.to_string()
    }
}

fn first_id(value: Option<&[u8]>) -> Option<String> {
    let text = String::from_utf8_lossy(value?).into_owned();
    if let Some(start) = text.find('<') {
        if let Some(end) = text[start + 1..].find('>') {
            let id = text[start + 1..start + 1 + end].trim().to_ascii_lowercase();
            if !id.is_empty() {
                return Some(id);
            }
        }
    }
    let bare = text.trim().trim_matches(|c| c == '<' || c == '>').to_ascii_lowercase();
    if bare.is_empty() {
        None
    } else {
        Some(bare)
    }
}

fn all_ids(value: Option<&[u8]>) -> Vec<String> {
    let Some(value) = value else {
        return Vec::new();
    };
    let text = String::from_utf8_lossy(value).into_owned();
    let mut ids = Vec::new();
    let mut rest = text.as_str();
    while let Some(start) = rest.find('<') {
        let after = &rest[start + 1..];
        let Some(end) = after.find('>') else {
            break;
        };
        let id = after[..end].trim().to_ascii_lowercase();
        if !id.is_empty() {
            ids.push(id);
        }
        rest = &after[end + 1..];
    }
    ids
}

fn addresses(value: Option<&[u8]>) -> String {
    let Some(value) = value else {
        return "[]".to_string();
    };
    let Ok(list) = parse_address_list(value) else {
        return "[]".to_string();
    };
    address_list_json(&list)
}

fn address_list_json(list: &AddressList) -> String {
    let mut out = String::from("[");
    for (index, mailbox) in list.mailboxes().enumerate() {
        if index > 0 {
            out.push(',');
        }
        let name = mailbox
            .display_name
            .as_deref()
            .map(esc)
            .unwrap_or_else(|| "null".to_string());
        out.push_str(&format!(
            "{{\"name\":{name},\"address\":{}}}",
            esc(&mailbox.address())
        ));
    }
    out.push(']');
    out
}

fn main() {
    let path = std::env::args().nth(1).expect("fixture path");
    let mut input = Vec::new();
    std::fs::File::open(&path)
        .expect("open fixture")
        .read_to_end(&mut input)
        .expect("read fixture");

    let mut parser = MessageParser::new(Limits::default()).expect("valid limits");
    let mut headers = sure_mime::HeaderBlock::default();
    let mut parts: Vec<Part> = Vec::new();
    let mut bodies: Vec<(String, Vec<u8>)> = Vec::new();
    let mut attachments: Vec<Attachment> = Vec::new();

    {
        let mut sink = |event: Event| match event {
            Event::Headers {
                path,
                headers: block,
            } if path.is_root() => {
                headers = block;
            }
            Event::PartStart(meta) => {
                let part_path = path_string(meta.path);
                let (content_type, charset) = match meta.content_type.as_ref() {
                    Some(media) => (
                        Some(format!("{}/{}", media.type_, media.subtype)),
                        media.param("charset").map(|param| param.value.clone()),
                    ),
                    None => (None, None),
                };
                let disposition = meta.disposition.as_ref().map(|value| match &value.kind {
                    DispositionKind::Inline => "inline".to_string(),
                    DispositionKind::Attachment => "attachment".to_string(),
                    DispositionKind::Other(token) => token.clone(),
                });
                if meta.is_attachment {
                    attachments.push(Attachment {
                        path: part_path.clone(),
                        filename: meta.filename.clone(),
                        content_type: content_type.clone(),
                        disposition: disposition.clone(),
                        content_id: meta.content_id.clone(),
                        size: 0,
                    });
                }
                parts.push(Part {
                    path: part_path,
                    content_type,
                    charset,
                    disposition,
                    filename: meta.filename,
                    content_id: meta.content_id,
                    is_attachment: meta.is_attachment,
                    is_multipart: meta.is_multipart,
                    depth: meta.depth,
                });
            }
            Event::BodyChunk { path, data } => {
                let part_path = path_string(path);
                if let Some((_, bytes)) = bodies
                    .iter_mut()
                    .find(|(existing, _)| existing == &part_path)
                {
                    bytes.extend_from_slice(&data);
                } else {
                    bodies.push((part_path, data));
                }
            }
            Event::PartEnd {
                path,
                decoded_bytes,
                ..
            } => {
                let part_path = path_string(path);
                if let Some(attachment) = attachments
                    .iter_mut()
                    .find(|attachment| attachment.path == part_path)
                {
                    attachment.size = decoded_bytes;
                }
            }
            _ => {}
        };
        parser.push(&input, &mut sink).expect("parse message");
        parser.finish(&mut sink).expect("finish message");
    }

    let subject = headers
        .first_value("subject")
        .map(|value| decode_encoded_words(value, 1_048_576))
        .unwrap_or_default();

    let mut out = String::new();
    out.push_str("{\"headers\":[");
    for (index, header) in headers.headers.iter().enumerate() {
        if index > 0 {
            out.push(',');
        }
        out.push_str(&format!(
            "{{\"name\":{},\"value\":{}}}",
            esc(&header.name),
            esc(&String::from_utf8_lossy(&header.value))
        ));
    }
    out.push_str("],\"subject\":");
    out.push_str(&esc(&subject));
    out.push_str(",\"from\":");
    out.push_str(&addresses(headers.first_value("from")));
    out.push_str(",\"to\":");
    out.push_str(&addresses(headers.first_value("to")));
    out.push_str(",\"cc\":");
    out.push_str(&addresses(headers.first_value("cc")));
    out.push_str(",\"bcc\":");
    out.push_str(&addresses(headers.first_value("bcc")));
    out.push_str(",\"replyTo\":");
    out.push_str(&addresses(headers.first_value("reply-to")));
    out.push_str(",\"messageId\":");
    out.push_str(&nullable(&first_id(headers.first_value("message-id"))));
    out.push_str(",\"inReplyTo\":");
    out.push_str(&nullable(&first_id(headers.first_value("in-reply-to"))));
    out.push_str(",\"references\":[");
    for (index, id) in all_ids(headers.first_value("references"))
        .iter()
        .enumerate()
    {
        if index > 0 {
            out.push(',');
        }
        out.push_str(&esc(id));
    }
    out.push_str("],\"parts\":[");
    for (index, part) in parts.iter().enumerate() {
        if index > 0 {
            out.push(',');
        }
        out.push_str(&format!(
            "{{\"path\":{},\"contentType\":{},\"charset\":{},\"disposition\":{},\"filename\":{},\"contentId\":{},\"isAttachment\":{},\"isMultipart\":{},\"depth\":{}}}",
            esc(&part.path),
            nullable(&part.content_type),
            nullable(&part.charset),
            nullable(&part.disposition),
            nullable(&part.filename),
            nullable(&part.content_id),
            part.is_attachment,
            part.is_multipart,
            part.depth
        ));
    }
    out.push_str("],\"bodies\":[");
    for (index, (part_path, bytes)) in bodies.iter().enumerate() {
        if index > 0 {
            out.push(',');
        }
        out.push_str(&format!(
            "{{\"path\":{},\"hex\":{}}}",
            esc(part_path),
            esc(&hex(bytes))
        ));
    }
    out.push_str("],\"attachments\":[");
    for (index, attachment) in attachments.iter().enumerate() {
        if index > 0 {
            out.push(',');
        }
        out.push_str(&format!(
            "{{\"path\":{},\"filename\":{},\"contentType\":{},\"disposition\":{},\"contentId\":{},\"size\":{}}}",
            esc(&attachment.path),
            nullable(&attachment.filename),
            nullable(&attachment.content_type),
            nullable(&attachment.disposition),
            nullable(&attachment.content_id),
            attachment.size
        ));
    }
    out.push_str("]}");
    println!("{out}");
}
