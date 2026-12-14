"""Corrected bilingual script (EN from the user's corrected old subtitles) + word timing.
Word times come from whisper word timestamps aligned to the script; gaps are interpolated."""
import json, re, difflib
CUES = [
("Hello teachers and classmates.", "Kính chào thầy cô và các bạn."),
("Today, I would like to present a meaningful video", "Hôm nay, em xin giới thiệu một video đầy ý nghĩa"),
("titled “Colorful Marbles”,", "mang tên “Những viên bi sắc màu”,"),
("produced by the Vietnam Animation Studio.", "do Hãng phim Hoạt hình Việt Nam sản xuất."),
("Look closely at a glass marble.", "Hãy nhìn thật kỹ một viên bi thủy tinh."),
("Inside it lies a tiny universe of light and color.", "Bên trong là cả một vũ trụ nhỏ của ánh sáng và sắc màu."),
("In the animated masterpiece “Colorful Marbles”,", "Trong kiệt tác hoạt hình “Những viên bi sắc màu”,"),
("that tiny universe tells a powerful story of courage and peace.", "vũ trụ nhỏ ấy kể một câu chuyện mạnh mẽ về lòng dũng cảm và hòa bình."),
("Set in Hanoi, December 1972,", "Lấy bối cảnh Hà Nội, tháng 12 năm 1972,"),
("the story introduces a little boy", "câu chuyện kể về một cậu bé"),
("whose greatest treasure is his collection", "có báu vật lớn nhất là bộ sưu tập"),
("of bright, sparkling marbles.", "những viên bi rực rỡ, lấp lánh."),
("Through every swirl of red and gold,", "Qua từng vòng xoáy đỏ và vàng,"),
("the film captures pure innocence,", "bộ phim ghi lại sự hồn nhiên trong trẻo,"),
("the simple joys of everyday life before the storm.", "những niềm vui giản dị thường ngày trước cơn bão."),
("Suddenly, the sky turns into fire and smoke", "Bỗng nhiên, bầu trời chìm trong lửa và khói"),
("as the historic 12-days-and-nights battle begins,", "khi trận chiến 12 ngày đêm lịch sử bắt đầu,"),
("shattering the quiet rhythm of childhood.", "phá vỡ nhịp sống bình yên của tuổi thơ."),
("Forced to evacuate the city,", "Buộc phải sơ tán khỏi thành phố,"),
("the boy holds tightly onto his marbles", "cậu bé nắm chặt những viên bi của mình"),
("as a fragile piece of hope and home.", "như một mảnh hy vọng và mái nhà mong manh."),
("Far away from Hanoi, every distant rumble of bombs", "Xa Hà Nội, mỗi tiếng bom vọng về từ xa"),
("makes him worry about his loved ones", "khiến cậu lo lắng cho những người thân yêu"),
("and the city he left behind.", "và thành phố cậu đã bỏ lại phía sau."),
("Yet whenever darkness falls, he takes out his marbles.", "Nhưng mỗi khi màn đêm buông xuống, cậu lại lấy những viên bi ra."),
("Their gentle glow becomes a quiet promise", "Ánh sáng dịu dàng của chúng trở thành một lời hứa lặng thầm"),
("that the light of peace will someday return.", "rằng ánh sáng hòa bình rồi sẽ trở lại."),
("Back in the heart of the city,", "Trở lại giữa lòng thành phố,"),
("brave soldiers of the Vietnam People’s Army", "những người lính dũng cảm của Quân đội Nhân dân Việt Nam"),
("stand firm behind anti-aircraft guns and radar screens,", "kiên cường bên pháo cao xạ và màn hình ra-đa,"),
("refusing to let the sky fall.", "quyết không để bầu trời sụp đổ."),
("They are ordinary young men", "Họ là những chàng trai bình thường"),
("who put aside their own dreams,", "gác lại ước mơ của riêng mình,"),
("facing danger night after night", "đối mặt hiểm nguy đêm này qua đêm khác"),
("so the little boy can dream safely.", "để cậu bé được bình yên mơ những giấc mơ."),
("Just like those colorful marbles,", "Giống như những viên bi sắc màu ấy,"),
("each soldier comes from a different corner of Vietnam,", "mỗi người lính đến từ một miền khác nhau của Tổ quốc,"),
("with a unique story,", "mang một câu chuyện riêng,"),
("yet together they shine as one unbreakable shield.", "nhưng cùng nhau họ tỏa sáng như một lá chắn không thể phá vỡ."),
("Through their sacrifice and resilience,", "Bằng sự hy sinh và lòng kiên cường của họ,"),
("the dark clouds finally clear,", "mây đen cuối cùng cũng tan,"),
("and Hanoi emerges victorious — wounded, yet proud.", "và Hà Nội chiến thắng — đầy thương tích, nhưng kiêu hãnh."),
("When the boy finally returns home,", "Khi cậu bé cuối cùng cũng trở về nhà,"),
("his marbles roll once again in the sunlight,", "những viên bi lại lăn dưới ánh nắng,"),
("no longer just toys, but symbols of a hard-won peace.", "không còn chỉ là đồ chơi, mà là biểu tượng của hòa bình đổi bằng xương máu."),
("Watching this film today", "Xem bộ phim hôm nay"),
("reminds us that the bright colors of our daily life —", "nhắc chúng ta rằng những sắc màu tươi sáng của cuộc sống thường ngày —"),
("our school, our laughter, our dreams —", "trường học, tiếng cười, ước mơ của chúng ta —"),
("were never free.", "chưa bao giờ tự nhiên mà có."),
("As we celebrate December 22nd,", "Nhân dịp kỷ niệm ngày 22 tháng 12,"),
("the founding anniversary of the Vietnam People’s Army,", "ngày thành lập Quân đội Nhân dân Việt Nam,"),
("our hearts are filled with deep respect and gratitude", "lòng chúng em tràn đầy sự kính trọng và biết ơn sâu sắc"),
("for every generation of soldiers.", "đối với mọi thế hệ người lính."),
("Just like colorful marbles shining brightly in the sun,", "Như những viên bi sắc màu lấp lánh dưới nắng,"),
("our peace today is painted by their quiet sacrifices.", "hòa bình hôm nay được tô vẽ bằng sự hy sinh thầm lặng của họ."),
("We salute the silent heroes who stood in the storm", "Chúng em kính chào những anh hùng thầm lặng đã đứng giữa bão giông"),
("so we could live in the light.", "để chúng em được sống trong ánh sáng."),
("Thank you, “chú bộ đội”, and happy December 22nd.", "Cảm ơn các chú bộ đội, và chúc mừng ngày 22 tháng 12!"),
]
# manual anchors (film seconds, word start) read off the old subtitle reveal, where whisper is missing/wrong
ANCH = {
 "Back": 297.5, "brave": 301.0, "Vietnam@29": 304.6, "Army": 305.9, "stand": 307.1, "firm": 308.3,
 "behind": 308.7, "anti-aircraft": 311.6, "radar": 312.9, "screens,": 313.6, "refusing": 314.6,
 "fall.": 318.0, "They": 343.6, "Through@40": 411.6, "resilience,": 413.0, "Set": 69.4, "Hanoi,@9": 69.9, "introduces": 74.6, "whose": 76.2, "Through@13": 122.0,
 "innocence,": 135.4, "joys": 140.0, "Forced": 207.4, "Watching": 477.4, "Thank": 544.6,
 "“chú": 545.6, "happy": 547.0, "December@58": 547.4, "22nd.@58": 548.2,
}
def norm(w): return re.sub(r"[^a-z0-9]", "", w.lower())
words = []  # (cue, idx, text)
for c, (en, vi) in enumerate(CUES):
    for i, w in enumerate(en.split()):
        if w in ("—",): continue
        words.append([c, i, w, None, None])
wh = [x for s in json.load(open('transcript.json')) for x in s['words']]
A = [norm(w[2]) for w in words]; B = [norm(x['w']) for x in wh]
sm = difflib.SequenceMatcher(None, A, B, autojunk=False)
for blk in sm.get_matching_blocks():
    for k in range(blk.size):
        if len(A[blk.a + k]) == 0: continue
        if blk.size < 2 and len(A[blk.a + k]) < 4: continue  # lone short matches are unreliable
        words[blk.a + k][3] = wh[blk.b + k]['s']; words[blk.a + k][4] = wh[blk.b + k]['e']
for w in words:
    for key in (w[2], f"{w[2]}@{w[0]+1}"):
        if key in ANCH:
            w[3] = ANCH[key]; w[4] = None
# enforce monotonic anchors (drop outliers)
last = -1
for w in words:
    if w[3] is not None:
        if w[3] <= last: w[3] = None; w[4] = None
        else: last = w[3]
# interpolate missing starts by character weight
idx = [i for i, w in enumerate(words) if w[3] is not None]
for a, b in zip(idx, idx[1:]):
    if b - a <= 1: continue
    ta, tb = words[a][3], words[b][3]
    wts = [len(words[k][2]) + 2 for k in range(a, b)]
    # don't stretch across long silences: cap the per-char speed
    tot = sum(wts); span = min(tb - ta, tot * 0.085)
    acc = 0
    for k in range(a + 1, b):
        acc += wts[k - a - 1]; words[k][3] = ta + span * acc / tot
cues = []
for c, (en, vi) in enumerate(CUES):
    ws = [w for w in words if w[0] == c]
    cues.append({"en": [w[2] for w in ws], "t": [round(w[3], 3) for w in ws], "vi": vi,
                 "last_e": ws[-1][4]})
for i, q in enumerate(cues):
    end_speech = q["last_e"] or q["t"][-1] + 0.5
    nxt = cues[i + 1]["t"][0] if i + 1 < len(cues) else 1e9
    q["start"] = round(q["t"][0] - 0.2, 3)
    q["end"] = round(min(nxt - 0.25, max(end_speech + 0.9, q["t"][-1] + 0.9)), 3)
    del q["last_e"]
json.dump(cues, open('cues.json', 'w'), ensure_ascii=False, indent=0)
for i, q in enumerate(cues):
    print(f"{i+1:2d} {q['start']:7.2f}-{q['end']:7.2f} ", " ".join(f"{w}/{t:.1f}" for w, t in zip(q['en'], q['t'])))
