// STUB(S04) An inbox that exists only in memory, with invented mail. Tests make it lose its history or refuse access.

export interface FakeMail {
  from: string
  to?: string
  subject: string
  html?: string
  text?: string
  /** The domain whose signature "Gmail" found valid, or null for none. */
  signedBy?: string | null
  /** Replaces Gmail's whole result, to test odd ones. */
  gmailResult?: string | null
  /** Headers the sender wrote, below Gmail's. */
  headers?: Record<string, string>
  receivedAt?: string
  encoding?: 'base64' | 'quoted-printable'
  /** Replaces the whole body, for mail that is built wrongly. */
  rawBody?: string
}
interface StoredMail {
  id: string
  receivedAt: string
  headers: { name: string; value: string }[]
  raw: Uint8Array
}

const wrap = (text: string): string => text.replace(/.{76}/g, '$&\r\n')
const encoders = {
  base64: (text: string) => wrap(Buffer.from(text).toString('base64')),
  'quoted-printable': (text: string) =>
    [...Buffer.from(text)]
      .map((byte) =>
        byte === 10 || (byte >= 32 && byte < 127 && byte !== 61)
          ? String.fromCharCode(byte)
          : `=${byte.toString(16).toUpperCase().padStart(2, '0')}`,
      )
      .join('')
      .split('\n')
      .map((line) =>
        line.replace(/.{70}(?=.)/g, (part) => part.replace(/(=[0-9A-F]?)?$/, (cut) => `=\r\n${cut}`)),
      )
      .join('\r\n'),
}

export function buildMail(mail: FakeMail, id = 'mail-1'): StoredMail {
  const {
    encoding = 'base64',
    receivedAt = '2027-01-04T15:00:00Z',
    signedBy = mail.from.split('@')[1] ?? '',
  } = mail
  const result =
    mail.gmailResult === undefined
      ? `mx.google.com; ${signedBy === null ? 'dkim=none' : `dkim=pass header.i=@${signedBy} header.s=s1 header.b=abc`}; spf=pass (google.com: domain of bounce@mailer.example designates 192.0.2.1 as permitted sender) smtp.mailfrom="bounce@mailer.example"; dmarc=pass (p=REJECT sp=REJECT dis=NONE) header.from=mailer.example`
      : mail.gmailResult
  const headers = [
    ...(result === null ? [] : [{ name: 'Authentication-Results', value: result }]),
    { name: 'From', value: `Example Sender <${mail.from}>` },
    { name: 'To', value: mail.to ?? 'reader@inbox.example' },
    { name: 'Subject', value: `=?utf-8?B?${Buffer.from(mail.subject).toString('base64')}?=` },
    { name: 'MIME-Version', value: '1.0' },
    ...Object.entries(mail.headers ?? {}).map(([name, value]) => ({ name, value })),
    { name: 'Content-Type', value: 'multipart/alternative; boundary="b1"' },
  ]
  const part = (type: string, text: string) =>
    `--b1\r\nContent-Type: text/${type}; charset=utf-8\r\nContent-Transfer-Encoding: ${encoding}\r\n\r\n${encoders[encoding](text)}\r\n`
  const body =
    mail.rawBody ??
    [
      ...(mail.text === undefined ? [] : [part('plain', mail.text)]),
      ...(mail.html === undefined ? [] : [part('html', mail.html)]),
      '--b1--\r\n',
    ].join('')
  const raw = Buffer.from(
    `${headers.map(({ name, value }) => `${name}: ${value}`).join('\r\n')}\r\n\r\n${body}`,
  )
  return { id, receivedAt, headers, raw: new Uint8Array(raw) }
}

export interface FakeInbox {
  /** Ids of the mails that were opened, so a test can prove which were not. */
  readonly opened: readonly string[]
  add(mail: FakeMail): string
  /** Forgets every position handed out so far, as Gmail does after a while. */
  loseHistory(): void
  /** From now on every call fails with this error. */
  refuseAccess(error: Error): void
  listSince(
    position?: string,
  ): Promise<{ status: 'ok'; mails: StoredMail[]; position: string } | { status: 'position-lost' }>
  open(id: string): Promise<Uint8Array>
}

export function createFakeInbox(): FakeInbox {
  const mails: StoredMail[] = []
  const opened: string[] = []
  let oldest = 0
  // Positions go on counting after a loss, so that a new one is never taken for a forgotten one.
  let lost = 0
  let refused: Error | undefined

  return {
    opened,
    add(mail) {
      const id = `mail-${mails.length + 1}`
      mails.push(buildMail(mail, id))
      return id
    },
    loseHistory() {
      lost++
      oldest = mails.length + lost
    },
    refuseAccess(error) {
      refused = error
    },
    listSince(position) {
      if (refused) return Promise.reject(refused)
      const from = position === undefined ? 0 : Number(position)
      if (position !== undefined && from < oldest) return Promise.resolve({ status: 'position-lost' })
      return Promise.resolve({
        status: 'ok',
        mails: mails.slice(Math.max(0, from - lost)),
        position: String(mails.length + lost),
      })
    },
    open(id) {
      if (refused) return Promise.reject(refused)
      const mail = mails.find((one) => one.id === id)
      if (!mail) return Promise.reject(new Error(`The fake inbox has no ${id}`))
      opened.push(id)
      return Promise.resolve(mail.raw)
    },
  }
}

export interface MailParts {
  /** Hidden text at the top that mail programs show beside the subject. */
  preview?: string
  lines?: string[]
  /** Pictures that hold the words, as many retailers send them. */
  pictures?: string[]
  /** Real addresses. They are in the text version only; the HTML has tracking links, as in real mail. */
  links?: string[]
  finePrint?: string
}

/** An invented retailer's mail, built the way the real ones are. */
export function buildRetailerMail({
  preview = '',
  lines = [],
  pictures = [],
  links = [],
  finePrint = '',
}: MailParts) {
  const track = (i: number) => `https://clicks.mailer.example/c/${i}`
  const html = `<!doctype html><html><head><title>Mail</title><style>.a{color:red}</style></head><body>
<div style="display:none; max-height:0">${preview}</div>
<table><tr><td style="font-size:0"><a href="${track(0)}"><img src="https://img.mailer.example/logo.png" alt="Example logo"></a></td></tr>
${lines.map((line, i) => `<tr><td style="font-size:0"><p style="font-size:16px">${line}</p><a href="${track(i + 1)}"></a></td></tr>`).join('\n')}
${pictures.map((alt) => `<tr><td><a href="${track(99)}"><img src="https://img.mailer.example/p.png" alt="${alt}"></a></td></tr>`).join('\n')}
<tr><td>You received this because you joined our list. <a href="${track(100)}">Unsubscribe</a></td></tr>
<tr><td>${finePrint}</td></tr></table><img src="https://open.mailer.example/o.gif" width="1" height="1"></body></html>`
  const text = [
    ...lines,
    ...pictures,
    ...links.map((link) => `[Shop](${link})`),
    'Unsubscribe',
    finePrint,
  ].join('\n')
  return { html, text }
}
