import React, { useState, useMemo, useEffect } from 'react';
import { DictionaryEntry, GameData, DictCategory, DICT_CATEGORIES } from '../data/types';
import { PropertyPanel } from '../components/PropertyPanel';
import { idGen } from './utils';
import { getApiConfig, translateBatch } from '../data/ai-generate';

interface Props {
  data: GameData;
  onChange: (entries: DictionaryEntry[]) => void;
}

const CULTURE_DATA: Record<string, { translation: string; explanation: string }> = {
  // 夏威夷语基础
  'Aloha': { translation: '你好/爱/再见', explanation: '夏威夷最常用的问候语，兼具你好、爱与再见的含义。源自原始波利尼西亚语，是夏威夷精神的象征。Aloha精神强调友善、和谐与相互尊重。' },
  'Mahalo': { translation: '谢谢', explanation: '夏威夷语中表达感谢的词。在机场、酒店、餐厅随处可闻。Mahalo nui loa 表示非常感谢。' },
  'Ohana': { translation: '家人', explanation: '不仅是血缘关系，也包括亲密的朋友和社区成员。《Lilo & Stitch》中最著名的台词就是"Ohana means family"。' },
  'Hui': { translation: '团体/俱乐部', explanation: '夏威夷语中表示群体、协会。冲浪时会说"Hui!"招呼伙伴们一起去追浪。' },
  'Pau': { translation: '结束/完成', explanation: `夏威夷语中表示完成了、结束了。餐厅里说Pau!意思是吃完了。周五下午说Aloha Friday, pau hana!——下班了！` },
  'Kapu': { translation: '禁忌/神圣', explanation: '古代夏威夷的禁忌制度，违反可能被处死。现在多见于标识牌，表示"禁止入内"或"神圣之地"。' },
  'Wahine': { translation: '女性/妻子', explanation: `夏威夷语中的女性。冲浪术语中保留了此词，也用于称呼女士。夏威夷大学女子运动队以Wahine命名。` },
  'Kane': { translation: '男性/丈夫', explanation: '夏威夷语中的男性。古代夏威夷社会中男女分工明确，Kane负责捕鱼和战斗。' },
  'Keiki': { translation: '孩子', explanation: "夏威夷语中的小孩。夏威夷非常重视儿童，很多节日活动都有专门的Keiki项目。餐厅菜单上的Keiki Menu就是儿童餐。" },
  'Kokua': { translation: '帮助/合作', explanation: '夏威夷精神中互相帮助的美德。如果说"我需要你的Kokua"，就是在请求帮助。是社区精神的体现。' },

  // 地名
  'Waikiki': { translation: '喷涌之水', explanation: '檀香山最著名的海滩区。名称源自夏威夷语"Wai"（水）和"kīkī"（喷涌）。历史上该地区有丰富的山泉溪流，曾是夏威夷皇室的度假胜地。' },
  'Honolulu': { translation: '避风港', explanation: '夏威夷州首府，名称源自夏威夷语"hono"（港湾）和"lulu"（庇护）。天然深水港，是太平洋航运的重要枢纽。' },
  'Honolulu International Airport': { translation: '檀香山国际机场', explanation: '全名丹尼尔·K·井上国际机场（Daniel K. Inouye International Airport），纪念夏威夷传奇参议员井上健一。这位日裔美国人二战时为美军作战失去右臂，后来成为美国最有影响力的政治家之一。机场代码HNL，到达大厅有露天花园和鸡蛋花树，一落地就能闻到夏威夷的味道。' },
  'Daniel K. Inouye': { translation: '丹尼尔·井上健一', explanation: '夏威夷最伟大的政治家，日裔美国人。二战时加入美军第442步兵团，在意大利战场失去右臂，获得荣誉勋章。后任美国参议员近50年，是日裔美国人平权运动的标志人物。檀香山机场以他命名。' },
  'Diamond Head': { translation: '钻石头山', explanation: '檀香山标志性火山口，夏威夷语称Lēʻahi。19世纪英国水手误将方解石结晶当作钻石而得名。徒步登顶可俯瞰Waikiki全景。' },
  'Kilauea': { translation: '喷涌/大量扩散', explanation: '夏威夷大岛上世界上最活跃的火山之一。自1983年以来几乎持续喷发，是火山女神Pele的居所。' },
  'Mauna Kea': { translation: '白山', explanation: '夏威夷大岛上的休眠火山，从海底算起是世界最高的山。山顶有世界级的天文台，冬季可能积雪。' },
  'Haleakala': { translation: '太阳之屋', explanation: 'Maui岛上的巨型火山口。传说半神Maui在此用绳索套住太阳，让它慢下来，使白天更长。' },
  'North Shore': { translation: '北岸', explanation: 'Oahu岛北岸，世界冲浪圣地。冬季海浪可达10米以上，举办世界冲浪冠军赛。夏季则风平浪静，适合初学者。' },
  'Hanauma Bay': { translation: '弯曲的海湾', explanation: 'Oahu岛最著名的浮潜地。原为火山口，海水涌入形成马蹄形海湾。珊瑚礁丰富，是海洋生物保护区。' },
  'Pearl Harbor': { translation: '珍珠港', explanation: "夏威夷语称Wai Momi（珍珠之水）。1941年日军偷袭此地，促使美国加入二战。现为历史纪念地。" },
  'Kualoa Ranch': { translation: '长脊背', explanation: 'Oahu岛东岸的私人自然保护区，被誉为"好莱坞的后花园"。《侏罗纪公园》《金刚》等多部电影在此取景。' },

  // 文化传统
  'Hula': { translation: '草裙舞', explanation: '夏威夷传统舞蹈，通过手势和身体动作讲述故事。古代只有男性可以表演，现代则是最具代表性的夏威夷文化符号。' },
  'Lei': { translation: '花环', explanation: '用鲜花编织的环饰。送花环是夏威夷待客的最高礼节，接受时应微笑低头。Plumeria和兰花是最常用的花材。' },
  'Luau': { translation: '夏威夷宴会', explanation: '传统夏威夷宴会。用地下炉灶（imu）烤制整只Kalua猪，配以芋泥（poi）、Lomi Lomi三文鱼沙拉等，伴随尤克里里和草裙舞表演。' },
  'Pele': { translation: '火山女神', explanation: '夏威夷神话中最重要的神祇之一，掌管火山、火焰、闪电和舞蹈。传说她脾气火爆但心地善良，居住在Kilauea火山口。' },
  'Mana': { translation: '精神力量', explanation: '波利尼西亚文化中广泛存在的超自然力量概念。人可以拥有mana，物品和地点也可以。酋长被认为拥有最多的mana。' },
  'Kahuna': { translation: '祭司/专家', explanation: '古代夏威夷的祭司阶层，掌握宗教、医学、航海等专业知识。现代夏威夷仍有Kahuna，但更多是文化传承者。' },
  'Imu': { translation: '地下炉灶', explanation: '夏威夷传统烹饪方法。在地上挖坑，放入烧热的石头，铺上植物叶子，放入整只猪，覆盖后焖烤数小时。' },
  'Poi': { translation: '芋泥', explanation: '夏威夷传统主食。将芋头蒸熟捣成泥，发酵后略带酸味。用手指蘸着吃是最地道的方式。营养丰富，容易消化。' },
  'Lomi Lomi': { translation: '按摩/揉搓', explanation: '夏威夷传统按摩疗法，也指一道用三文鱼、番茄和洋葱制作的凉拌菜。Lomi Lomi massage是波利尼西亚式深度按摩。' },

  // 食物饮品
  'Mai Tai': { translation: '最好的（塔希提语）', explanation: '1944年Victor Bergeron在加州创作。客人品尝后高呼"Mai Tai - Roe Ae!"（塔希提语：最好的！）。是波利尼西亚文化对世界鸡尾酒的经典贡献。' },
  'Blue Hawaii': { translation: '蓝色夏威夷', explanation: '1957年为电影《Blue Hawaii》创作的鸡尾酒。伏特加、蓝柑橘酒（Blue Curaçao）、椰奶和菠萝汁，颜色如夏威夷海洋。' },
  'Blue Curaçao': { translation: '蓝柑橘利口酒', explanation: '一种用加勒比Curaçao岛苦橙皮调味的蓝色利口酒。虽然是加勒比产物，但它是Blue Hawaii和Lava Flow等夏威夷鸡尾酒的灵魂配料，赋予饮品标志性的蔚蓝色。本身柑橘味清甜，酒精度通常在20-25%。' },
  'Lava Flow': { translation: '熔岩流淌', explanation: '灵感来自火山岩浆入海的鸡尾酒。草莓红如熔岩，椰奶白似蒸汽，蓝色柑橘酒代表海洋。视觉冲击力极强。' },
  'Kalua Pig': { translation: '烤猪', explanation: '夏威夷Luau的核心菜肴。整只猪在imu中慢烤，肉质酥烂，带有独特的烟熏香气。' },
  'Poke': { translation: '切块', explanation: '夏威夷经典生鱼料理。金枪鱼切块，拌以酱油、芝麻油、海藻和夏威夷海盐。现已风靡全球。' },
  'Shave Ice': { translation: '刨冰', explanation: `夏威夷标志性甜品。细如雪的刨冰淋上彩色糖浆，底下藏着冰淇淋或红豆。Matsumoto's是最有名的店。` },
  'Kona Coffee': { translation: '科纳咖啡', explanation: '夏威夷大岛Kona地区出产的咖啡。火山土壤和独特气候造就了其柔滑醇厚的口感，是世界顶级咖啡之一。' },
  'Haupia': { translation: '椰奶布丁', explanation: '夏威夷传统甜点。用椰奶和淀粉制成，口感柔滑清甜。常出现在Luau宴会和婚礼中。' },

  // 自然
  'Plumeria': { translation: '鸡蛋花', explanation: '夏威夷代表性花卉。香气甜美，花色从纯白到深粉。常用于制作花环，是热情好客的象征。' },
  'Hibiscus': { translation: '芙蓉/木槿', explanation: '夏威夷州花。黄色hibiscus是夏威夷特有品种。花朵大而艳丽，但每朵只开一天。' },
  'Honu': { translation: '海龟', explanation: '夏威夷绿海龟。在夏威夷文化中被视为神圣的守护灵（aumakua）。现在受法律保护，不可触摸或打扰。' },
  'Nene': { translation: '夏威夷雁', explanation: '夏威夷州鸟，也是世界最稀有的雁类。仅存于夏威夷群岛，是濒危物种保护的成功案例。' },
  'Humpback Whale': { translation: '座头鲸', explanation: '每年冬季从阿拉斯加迁徙到夏威夷温暖海域繁衍。12月到4月是观鲸最佳季节，Maui岛是最佳观赏地。' },

  // 乐器
  'Ukulele': { translation: '尤克里里', explanation: '源自葡萄牙移民带来的四弦小吉他，在夏威夷发扬光大。名称意为"跳跃的跳蚤"，形容弹奏时手指快速移动。' },
  'Slack Key Guitar': { translation: '松弦吉他', explanation: '夏威夷独有的吉他演奏风格。调弦放松后产生独特的共鸣音色。19世纪由墨西哥牛仔传入，夏威夷人发展出独有技法。' },

  // 活动/体验
  'Surfing': { translation: '冲浪', explanation: '古代夏威夷皇室运动，称为"heʻe nalu"（浪上滑行）。夏威夷是现代冲浪的发源地，North Shore冬季海浪世界闻名。Duke Kahanamoku在20世纪初把冲浪带到澳洲和美国西海岸，改变了全球的海洋文化。' },
  'Pipeline': { translation: '筒状浪区', explanation: 'North Shore最传奇的冲浪点。冬季海浪冲到浅礁上卷成完美的空心圆筒——冲浪者站在水墙里面，外面看不见他。也是世界上最危险的浪之一：筒塌了直接把人砸进锋利的礁石。每年12月的Pipeline Masters是世界冲浪冠军赛的终极战场。Duke说过，最好的浪是那种你觉得会死的。' },
  'Barrel Wave': { translation: '筒浪/管浪', explanation: '冲浪术语中最梦幻的浪型——浪卷成一个空心圆筒，冲浪者被水墙包围。Pipeline是全世界出筒浪最多的地方。从外面看你消失了，只有一道白水从筒里喷出来——那是冲浪者在筒里呼出的气，叫"the spit"。' },
  'Gnarly': { translation: '危险/牛X', explanation: '冲浪词汇中最万能的一个词。原意是"崎岖凶险"——形容那种让人腿软的巨浪。后来冲浪文化把它变成了一个赞美词：一个Gnarly的浪是值得敬畏的，一个Gnarly的人是不怕死的。在夏威夷海滩上听到有人说"That was gnarly"，他不是在抱怨，是在致敬。' },
  'Stoked': { translation: '激动/热血沸腾', explanation: '冲浪人表达兴奋的方式。不是普通的开心，是那种看到好浪的时候心脏狂跳、划水的手臂都在抖的状态。"I\'m so stoked"——我等不及了。这个词从冲浪文化扩散到整个极限运动圈，现在你可以在任何让人肾上腺素飙升的场景用。' },
  'Wipeout': { translation: '被浪拍翻', explanation: '冲浪者最狼狈也最光荣的瞬间。站在板上算赢，被浪砸进水里算活该。Pipeline的Wipeout尤其惨烈——不是砸进水里，是砸进礁石。冲浪圈有个说法：你没被Wipeout过，说明你从来没试过真正的大浪。' },
  'Hang Ten': { translation: '挂十趾', explanation: '长板冲浪的终极动作——十根脚趾全部伸出板头悬在浪尖上。60年代夏威夷长板文化的标志性动作，需要完美的平衡和节奏感。做到的人少，做出来好看的人更少。现在更多是一种态度——"go hang ten"意思是放轻松、尽情玩。' },
  'Goofy Foot': { translation: '反脚', explanation: '冲浪姿势分类——右脚在前叫Goofy Foot，左脚在前叫Regular。跟滑板一样。名字来源是1937年迪士尼的Goofy卡通片里他冲浪时右脚在前，冲浪圈从此管反脚叫Goofy。"You goofy?"是在问你站姿，不是骂你傻。' },
  'Localism': { translation: '地盘意识', explanation: '冲浪圈的灰色地带。某些浪点——尤其是Pipeline——有不成文的"本地优先"规矩。不是写在牌子上，是刻在水里。外地人抢了本地人的浪会被骂、被瞪、最糟的情况被按进水里。它不美好，但它真实。Koa这种人不参与——他来得最早走得最晚，没人找他麻烦。' },
  'Outrigger Canoe': { translation: '舷外支架独木舟', explanation: '波利尼西亚人穿越太平洋的主要交通工具。带有侧边浮筒的独木舟，稳定性极好。现在也是受欢迎的旅游体验项目。' },
  'Snorkeling': { translation: '浮潜', explanation: '夏威夷最受欢迎的水上活动之一。Hanauma Bay和Molokini Crater是世界级浮潜地。只需面镜和呼吸管就能观赏珊瑚礁和热带鱼。' },
  'Sunset Sail': { translation: '日落航行', explanation: '夏威夷经典浪漫体验。乘坐双体帆船出海，在太平洋上欣赏日落。冬季还可能看到座头鲸。' },

  // 日常用语
  'Lanai': { translation: '阳台/露台', explanation: '夏威夷特有的有顶半开放阳台。源自夏威夷热带气候的居住智慧，是享受海风的最佳场所。' },
  'E komo mai': { translation: '欢迎', explanation: '夏威夷语招呼客人进来的说法。酒店和商店门口经常可以看到。给人温暖热情的进门体验。' },
  'A hui hou': { translation: '再见/再会', explanation: '夏威夷语的道别语，直译是"直到我们再见面"。比Aloha更正式的道别方式。' },
  'Shaka': { translation: '放松/你好', explanation: '夏威夷标志性手势：握拳伸出拇指和小指，轻轻摇晃。起源于冲浪文化，表示"hang loose"——放轻松。' },
  'Slippah': { translation: '拖鞋', explanation: '夏威夷Pidgin英语中的拖鞋（slipper的变体）。在夏威夷，进屋脱鞋是基本礼节，门口总能看到一排slippah。' },

  // 更多食物
  'Spam Musubi': { translation: '午餐肉饭团', explanation: '夏威夷最接地气的街头食物。烤过的午餐肉片放在米饭上，用海苔裹住，像一个巨型寿司。二战期间美军大量供应Spam午餐肉，战后夏威夷人将其融入本地饮食，成为最具代表性的平民美食。' },
  'Malasada': { translation: '葡萄牙油炸面团', explanation: `葡萄牙移民带来的甜点，在夏威夷大受欢迎。外酥内软的炸面团裹满糖粉，热的时候最好吃。Leonard's Bakery的Malasada是当地传奇，每天门口排长队。` },
  'Loco Moco': { translation: '夏威夷盖饭', explanation: '夏威夷独有的comfort food：白米饭上放汉堡肉饼，盖一个太阳蛋，淋满棕色肉汁。诞生于1949年Hilo的一家餐厅，几个青少年要求厨师做点便宜又管饱的东西，于是这道奇妙的组合诞生了。' },
  'POG': { translation: '百香果橙番石榴汁', explanation: 'Passionfruit-Orange-Guava的缩写。夏威夷最受欢迎的果汁，酸酸甜甜的粉色饮料，几乎每个超市和早餐桌上都能看到。冷藏后加冰喝，是夏威夷炎热午后的标配。' },

  // 更多地点
  'Iolani Palace': { translation: '伊奥拉尼皇宫', explanation: '美国领土上唯一的皇宫。夏威夷王国最后两位君主卡拉卡瓦国王和莉莉乌卡拉尼女王曾在此居住。1893年王国被推翻后，这里见证了夏威夷主权的陨落。现在作为博物馆，讲述那段被吞并的历史。' },
  'Byodo-In Temple': { translation: '平等院', explanation: 'Oahu岛上的一座日式佛寺，仿照日本京都平等院建造。坐落于翠绿的山谷中，被锦鲤池环绕。寺内有9英尺高的佛像，钟声可传遍整个山谷。是日裔社区对夏威夷文化贡献的纪念碑。' },
  'Polynesian Cultural Center': { translation: '波利尼西亚文化中心', explanation: '位于Oahu北岸的露天博物馆，展示夏威夷、萨摩亚、汤加、塔希提、斐济、新西兰毛利等六个波利尼西亚岛屿群的文化。划独木舟、学跳草裙舞、品尝各地美食，是了解波利尼西亚文化的窗口。' },

  // 更多文化
  'King Kamehameha': { translation: '卡美哈美哈国王', explanation: '夏威夷王国的统一者和开国君主。1810年统一了所有夏威夷岛屿，建立了夏威夷王国。他的雕像矗立在檀香山最高法院前，每年6月11日King Kamehameha Day人们会用无数花环装饰它。' },
  'Queen Liliuokalani': { translation: '莉莉乌卡拉尼女王', explanation: '夏威夷王国最后一位君主。她是一位才华横溢的音乐家，创作了著名的《Aloha Oe》。1893年在美国商人发动的政变中被推翻，为避免流血选择退位。她的故事是夏威夷历史中最令人心碎的一章。' },
  'Merrie Monarch': { translation: '快乐君王节', explanation: '每年复活节后在Hilo举行的草裙舞大赛，以热爱歌舞的卡拉卡瓦国王（别称Merrie Monarch）命名。是全球最顶级的草裙舞赛事，舞者从世界各地赶来参赛，相当于草裙舞界的奥运会。' },
  'Kukui Nut': { translation: '石栗/烛果', explanation: '夏威夷州树石栗的果实。古代夏威夷人将石栗果串在椰子叶上用作蜡烛，kukui的意思就是"光"。现在kukui nut lei是男性常用的花环，象征启蒙和保护。' },

  // 更多日常
  'Talk Story': { translation: '闲聊/唠嗑', explanation: '夏威夷Pidgin英语中表示轻松聊天的说法。不一定要讲故事，就是坐下来慢慢聊，分享生活中的小事。是夏威夷慢生活态度的体现。在街角小店、海滩上、阳台上，到处都有人在talk story。' },
  'Pau Hana': { translation: '下班/收工', explanation: "夏威夷语pau（结束）+ hana（工作）。周五下午听到有人说'Pau hana!'就是下班了，往往意味着去喝一杯。Waikiki很多酒吧有pau hana happy hour，周五下午四点后挤满刚下班的人。" },
  'Howzit': { translation: '你好/怎么样', explanation: '夏威夷Pidgin英语的经典问候语，是"How is it?"的缩合。比Aloha更日常，比Hello更夏威夷。用在朋友之间，带着一种慵懒的亲切感。问"Howzit?"就是打个招呼，不一定真要回答。' },

  // 更多自然
  'Rainbow State': { translation: '彩虹之州', explanation: '夏威夷的别名。由于频繁的太阳雨，夏威夷几乎每天都有彩虹，有时甚至同时出现多道。车牌上印着彩虹，大学运动队叫Rainbow Warriors，彩虹是夏威夷日常生活的一部分。' },
  'Mauka': { translation: '山的方向', explanation: '夏威夷语中表示"朝山的方向"。和mauka相对的是makai（朝海的方向）。在夏威夷问路时，当地人不用东南西北，而用mauka（靠山）和makai（靠海）来指方向。Oahu岛上mauka就是往北，makai就是往南。' },
  'Makai': { translation: '海的方向', explanation: '夏威夷语中表示"朝海的方向"。夏威夷人用mauka（山）和makai（海）来定向，因为岛屿上任何地方都能看到山或海。找房子时，"makai side"意味着能看到海景，价格更高。' },

  // Duke Kahanamoku
  'Duke Kahanamoku': { translation: '杜克·卡哈纳莫库', explanation: '现代冲浪之父，也是夏威夷最伟大的运动员。1912年和1920年奥运会为美国夺得游泳金牌，同时向世界展示冲浪。他的冲浪板现在仍在Waikiki海滩上的雕像里，雕像手臂张开欢迎每一个来夏威夷的人。他是夏威夷的Aloha精神的化身——强壮、友善、与大海融为一体。' },
  'Duke': { translation: '杜克', explanation: `在夏威夷提到Duke只有一个意思——Duke Kahanamoku。Waikiki海滩上的Duke雕像是最著名的地标，每个游客都会和它合影。Duke's Waikiki餐厅和酒吧以他的名字命名，是看日落喝Mai Tai的圣地。他去世于1968年，骨灰撒入他一生热爱的Waikiki海浪中。` },

  // 神话
  'Maui': { translation: '毛伊（半神）', explanation: '波利尼西亚神话中最著名的半神英雄。传说他用鱼钩钓起了夏威夷群岛，还在Haleakala山顶用绳索套住太阳，让它走慢一点，让白天更长。Moana电影里的Maui就是这个角色，但在夏威夷传说中他更威严也更淘气。' },

  // 更多食物
  'Saimin': { translation: '夏威夷拉面', explanation: '夏威夷独有的汤面，融合了中国、日本、菲律宾和韩国的影响。热汤里是细鸡蛋面，配上叉烧、鱼板、午餐肉、葱花和一片海苔。在种植园时代，不同族裔的工人各自带食材一起煮，煮出了这道混血美食。' },
  'Manapua': { translation: '夏威夷叉烧包', explanation: '源自广东的叉烧包（char siu bao），在夏威夷进化成更大的版本。Pidgin英语把"mea ono puaa"（猪肉点心）简化为manapua。粉色外皮的是传统叉烧味，还有咖喱鸡、芋泥、热狗等夏威夷本土化口味。' },
  'Li Hing Mui': { translation: '话梅粉', explanation: '夏威夷人的秘密武器——咸酸甜的干话梅磨成的粉。撒在菠萝上、刨冰上、软糖上、爆米花上，甚至鸡尾酒边上。是中国移民带来的腌梅子演变的夏威夷版本，比原版更甜更多彩。游客第一次吃会皱眉，第二次会上瘾。' },
  'Macadamia Nut': { translation: '夏威夷果', explanation: '虽然原产澳大利亚，但夏威夷是第一个商业化种植夏威夷果的地方。大岛上的Mauna Loa工厂是全球最大的夏威夷果加工厂。蒜香烤制的最经典，裹巧克力的最受欢迎，生吃最健康。' },

  // 更多地点
  'Road to Hana': { translation: '哈纳之路', explanation: 'Maui岛上世界最美的公路之一。仅52英里却有620个弯道和59座单车道桥，穿越瀑布、雨林、悬崖和黑沙滩。开完全程需要一整天，但每个弯道后面都是明信片般的风景。' },
  'Waimea Canyon': { translation: '威美亚峡谷', explanation: 'Kauai岛上的"太平洋大峡谷"。红色的火山岩峡谷深达千米，雨季时无数瀑布从峭壁倾泻而下。和亚利桑那大峡谷不同，这里漫山翠绿，彩虹常年横跨谷顶。' },
  'Napali Coast': { translation: '纳帕利海岸', explanation: 'Kauai岛北岸的壮丽海岸线，陡峭的翠绿色悬崖直插入太平洋。只能通过直升机、船或徒步11英里的Kalalau Trail到达。《侏罗纪公园》的直升机场景就在此拍摄。' },
  'Lanikai Beach': { translation: '天堂之海', explanation: 'Oahu岛上被誉为"夏威夷最美海滩"的半月形白沙滩。水清见底，沙子细软如面粉。Mokulua两座小岛正好浮在海面上。清晨日出时海面呈现至少五种蓝色。' },

  // 植物
  'Monstera': { translation: '龟背竹', explanation: '夏威夷随处可见的热带观叶植物，巨大的叶片上有着独特的裂孔。在夏威夷不仅作为园艺植物，其图案还广泛出现在衬衫、明信片和墙纸设计上，是热带美学的代表。' },
  'Bird of Paradise': { translation: '天堂鸟/鹤望兰', explanation: '花朵形状像一只准备起飞的热带鸟，橙蓝配色极其张扬。夏威夷路边和酒店花园里随处可见，随手一拍就是热带大片。象征自由、美好和异域风情。' },

  // 更多文化
  'Aloha Shirt': { translation: '夏威夷衬衫', explanation: '印满热带图案的宽松衬衫，夏威夷男士的正装。起源于20世纪30年代，日本移民用和服布料制作。如今从街头到董事会都有人穿，夏威夷的"business casual"就是Aloha Shirt配长裤。' },
  'IZ': { translation: 'Israel Kamakawiwo\'ole', explanation: '夏威夷最伟大的音乐传奇，体重超过300公斤的温柔巨人。他只用一把尤克里里演唱的《Somewhere Over the Rainbow / What a Wonderful World》成为全球热门，出现在无数电影和广告中。1997年仅38岁去世，夏威夷降半旗致哀。他那纯净的嗓音至今无人能及。' },
  'Pidgin': { translation: '夏威夷洋泾浜英语', explanation: '种植园时代不同族裔工人之间交流形成的混合语言，以英语为基础融入夏威夷语、日语、中文、葡萄牙语和菲律宾语的词汇和语法。不是"不标准的英语"，而是一门有自己规则和诗意的完整语言。夏威夷银行有Pidgin ATM选项，大学有Pidgin课程。' },
  'Da Kine': { translation: '那个/那个啥', explanation: 'Pidgin英语中最万能的词，可以指任何东西。想不起名字的东西叫da kine，最棒的东西也叫da kine。如果你不知道说什么，就说da kine，夏威夷人都懂。相当于"那啥"、"内个"，但带着夏威夷的慵懒感。' },

  // 军事历史
  '442nd Infantry Regiment': { translation: '第442步兵团', explanation: '二战中美军最功勋卓著的部队，全由日裔美国人组成，其中大多数来自夏威夷。他们的座右铭是"Go For Broke"（孤注一掷）。在欧洲战场用最惨重的伤亡换取了最多的勋章，21名成员获得荣誉勋章。他们是在集中营关押家人的情况下为美国而战的。' },
  'USS Arizona Memorial': { translation: '亚利桑那号纪念馆', explanation: '珍珠港袭击中最著名的沉舰遗址。1941年12月7日，日本飞机炸沉了亚利桑那号战列舰，1177名官兵阵亡。现在白色纪念馆横跨沉舰残骸之上，仍有油滴从船体渗出——被称为"亚利桑那之泪"。' },

  // 植物园/咖啡
  'Kona': { translation: '科纳', explanation: '夏威夷大岛西海岸的Kona地区，因火山土壤和独特微气候出产世界顶级咖啡。Kona咖啡柔滑醇厚，酸度低，是少数能在产地直接喝到单一庄园的精品咖啡。每年11月的Kona Coffee Cultural Festival吸引全球咖啡爱好者。' },

  // 夏威夷服饰
  'Muumuu': { translation: '穆穆袍', explanation: '夏威夷女性标志性服装——宽松长裙，花色茂盛热烈。19世纪传教士来时无法接受夏威夷女性裸上身只穿草裙，用宽大布料盖住她们全身。夏威夷女人反手把这块布改成了最鲜艳自由的设计。Alfred Shaheen在50-60年代将Muumuu提升为高级艺术，他的老印花如今在vintage店能卖到几百美元。' },
  'Alfred Shaheen': { translation: '阿尔弗雷德·沙欣', explanation: '夏威夷时装史上最重要的人物。50-60年代将Muumuu从家用便服提升为高级时装，自己设计印花、自己染布、自己做衣服。他的热带印花没有一个是现成买的——全手绘，灵感来自夏威夷自然和亚洲艺术。一件保存完好的Shaheen原版Muumuu现在是vintage收藏家的圣杯。' },
  'Holoku': { translation: '长款穆穆袍', explanation: 'Muumuu的正式版本，长到脚踝，带裙裾和蕾丝边。夏威夷女性在婚礼、毕业典礼等正式场合穿的礼服。老料子上的贝壳扣和手工蕾丝是鉴别vintage真品的关键。' },
  'Palaka': { translation: '蓝白格纹布', explanation: '种植园时代工装布料的蓝白格子图案。最初是男工的工服，后来夏威夷女人把它做成衬衫裙和短裙，变成一种复古工装风格。今天Palaka是夏威夷独有的传统布料符号，从衬衫到家居布艺到咖啡杯都能看到。' },

  // 手工珠宝
  'Niihau Shell': { translation: '尼豪岛贝壳', explanation: '夏威夷最珍贵的珠宝原料，只产自禁入的私人岛屿Niihau。贝壳大小只有米粒大，颜色从纯白、淡粉到深棕，一颗一颗手工穿孔。一个三排花环需要几百颗小贝壳，熟练的Aunty也要做两三年。售价几千到上万美元，全夏威夷会这门手艺的不超过十个老人。买一条就是帮这门手艺多活一代人。' },
  'Puka Shell': { translation: '天然孔贝壳', explanation: '中间天然有孔的碎贝壳碎片。70年代冲浪文化把Puka Shell手链带成全球潮流，Duke Kahanamoku也戴过。真正的天然Puka Shell现在是收藏级，市面上绝大部分是人工打孔的仿品。辨别方法：天然的每个孔的形状和磨损都不同。' },
  'Cowrie Shell': { translation: '货贝/子安贝', explanation: '古波利尼西亚人当货币用的小贝壳。一只Cowrie能买一条独木舟的航行许可，一串Cowrie是酋长的身份标志。后来缝在衣物和战帽上当护身符。现在做成耳坠和项链，有一种古夏威夷的威严感。' },
  'Momi': { translation: '珍珠', explanation: '夏威夷语的"珍珠"。夏威夷珍珠产自黑唇牡蛎，跟大溪地黑珍珠同源，颜色偏银灰到深绿，和日本Akoya的纯白完全不同。产量极少，珠宝铺里一颗Momi吊坠比一串白珠项链还贵。光线一转，灰色里翻出绿光。' },
  'Heirloom Bracelet': { translation: '传家宝手镯', explanation: '夏威夷最经典的珠宝——实金打造，表面黑色珐琅刻着名字或Aloha字样。起源于19世纪末，英国的维多利亚女王送了一只金手镯给夏威夷公主，从此成了传统。夏威夷每个小女孩成年时最想要的礼物。不是戴着炫耀的，是戴着"被记得"的。' },
  'Pohaku': { translation: '石头', explanation: '夏威夷语的"石头"。但在手工珠宝铺里这个词另有一层含义：火山玄武岩打磨的吊坠和按摩石。每个岛的石头颜色不同——大岛的偏黑，Kauai的泛红，Maui的带灰蓝。传说Pele不允许任何人从夏威夷带走火山石，违者会被诅咒。珠宝铺店员卖你火山石吊坠时会半开玩笑地说这句话。' },

  // 更多花材
  'Tuberose': { translation: '晚香玉/夜来香', explanation: '夏威夷花环中最香的白色小花。香味比鸡蛋花浓十倍，晚上尤其强烈。Tuberose Lei是晚宴和约会时戴的高级花环。夏威夷人相信它的香气能唤起被遗忘的回忆。' },
  'Maile': { translation: '森林藤蔓', explanation: '夏威夷最神圣的花环材料。不是花，而是一种只在原始雨林深处生长的藤蔓植物，有着独特的香草加森林气息。只有婚礼和新娘毕业典礼才能戴Maile Lei。古代酋长之间和解时，互赠Maile Lei代表永不再战。' },

  // 波利尼西亚文化中心相关
  'Haka': { translation: '毛利战舞', explanation: '新西兰毛利人的传统战舞。用力跺脚、拍胸膛、瞪大眼睛、伸出舌头，用全身动作宣告"我不是来开玩笑的"。新西兰All Blacks橄榄球队每场比赛前都要跳Haka，把对手吓得脸色发白。PCC的新西兰村可以学，教你的毛利大汉会认真告诉你："舌头要伸到下巴。"' },
  'Talofa': { translation: '你好（萨摩亚语）', explanation: '萨摩亚语的问候语。在PCC的Samoa村，赤膊的萨摩亚大汉会一边爬椰子树摘椰子一边冲你喊Talofa。萨摩亚文化极重家族和尊重，打招呼的方式和语气比说什么更重要。' },
  'Fire Knife Dance': { translation: '火刀舞', explanation: '萨摩亚传统舞蹈的极端版本。舞者手持两端点燃火焰的长刀，在高速旋转、抛接和托举中让火焰画出光环。PCC晚上的压轴表演。最初只是用普通长刀跳的勇士舞，1946年一个大胆的萨摩亚舞者把刀两端包上浸满煤油的布点燃了——火刀舞就此诞生。' },
};

function autoGenerate(data: GameData): DictionaryEntry[] {
  const existing = new Set(data.dictionary?.map(e => e.word.toLowerCase()) || []);
  const entries: DictionaryEntry[] = [];

  const add = (word: string, translation: string, explanation: string, tags?: string[], _type?: 'culture' | 'travel') => {
    if (!word || existing.has(word.toLowerCase())) return;
    if (/^[一-鿿\s]+$/.test(word)) return;
    existing.add(word.toLowerCase());
    const t = _type || 'culture';
    const entry: DictionaryEntry = {
      id: idGen('dict'), word, translation, explanation, source: '自动生成', tags: tags || [],
      phonetic: '', audio: '', type: t,
      category: autoClassify(word, explanation, t),
      npcIds: [], bonusHint: '',
    };
    entries.push(entry);
  };

  // 文化词条生成 — translation 从 CULTURE_DATA 获取，culture note 保留人为编写的内容
  Object.entries(CULTURE_DATA).forEach(([word, info]) => {
    add(word, info.translation, info.explanation);
  });

  // 从已有的 narration/aiPrompt 文本中检测文化词
  const allTexts: string[] = [];
  (data.scenePrompts || []).forEach(sp => {
    if (sp.narrationEn) allTexts.push(sp.narrationEn);
    if (sp.narrationZh) allTexts.push(sp.narrationZh);
    if (sp.aiPrompt) allTexts.push(sp.aiPrompt);
    (sp.sceneBlocks || []).forEach(b => {
      (b.elements || []).forEach(el => {
        if (el.textEn) allTexts.push(el.textEn);
        if (el.textZh) allTexts.push(el.textZh);
        if (el.ai_prompt) allTexts.push(el.ai_prompt);
      });
    });
  });

  Object.keys(CULTURE_DATA).forEach(word => {
    const found = allTexts.some(t => t.includes(word));
    if (found && !existing.has(word.toLowerCase())) {
      const info = CULTURE_DATA[word];
      add(word, info.translation, info.explanation);
    }
  });

  return entries;
}

// 手动添加时自动查词典获取释义
async function lookupAndAdd(
  word: string,
  dict: DictionaryEntry[],
  onChange: (entries: DictionaryEntry[]) => void,
) {
  const ne: DictionaryEntry = { id: idGen('dict'), word, translation: '查询中…', explanation: '', source: '手动', tags: [], phonetic: '', audio: '', type: 'travel', category: '旅行用语', npcIds: [], bonusHint: '' };
  onChange([...dict, ne]);

  const lookup = await dictLookup(word);
  if (lookup && lookup.phonetic) {
    onChange(dict.map(x => x.id === ne.id ? {
      ...x,
      phonetic: lookup.phonetic,
      audio: lookup.audio,
    } : x));
  } else {
    onChange(dict.map(x => x.id === ne.id ? {
      ...x,
      translation: '（词典未收录，请手动填写）',
    } : x));
  }
}

function getWordIcon(e: DictionaryEntry): string {
  const txt = (e.word + ' ' + e.translation + ' ' + e.explanation).toLowerCase();
  if (/drink|cocktail|mai tai|blue hawaii|lava flow|pog|beer|wine|juice|coffee|kona/.test(txt)) return '🍹';
  if (/food|poke|spam|malasada|loco moco|saimin|manapua|pig|kalua|poi|haupia|shave ice|dessert|nut|macadamia|li hing/.test(txt)) return '🍽️';
  if (/ocean|sea|wave|surf|beach|bay|coast|water|snorkel|whale|turtle|honu|coral|reef/.test(txt)) return '🌊';
  if (/volcano|lava|pele|kilauea|mauna|haleakala|crater|fire/.test(txt)) return '🌋';
  if (/mountain|trail|hike|canyon|valley|road to|cliff|waterfall/.test(txt)) return '⛰️';
  if (/flower|lei|plumeria|hibiscus|tuberose|maile|plant|garden|monstera|bird of paradise/.test(txt)) return '🌸';
  if (/hula|dance|music|ukulele|guitar|slack key|song|drum|merrie monarch|iz |israel|fire knife|haka/.test(txt)) return '🎵';
  if (/king|queen|royal|palace|kamehameha|liliuokalani|chief|kahuna|heiau|temple/.test(txt)) return '👑';
  if (/shirt|muumuu|holoku|palaka|dress|fashion|aloha shirt|jewelry|shell|bracelet|heirloom/.test(txt)) return '👗';
  if (/pearl|momi|necklace|gold|puka|niihau|cowrie|pohaku/.test(txt)) return '💎';
  if (/language|word|pidgin|hawaiian|aloha|mahalo|ohana|hui|pau|kapu|wahine|kane|keiki|kokua|howzit|da kine|slippah|lanai|talk story/.test(txt)) return '🗣️';
  if (/airport|plane|travel|flight|trip|tour|visit|hotel|resort/.test(txt)) return '✈️';
  if (/war|military|pearl harbor|uss |442nd|regiment|battalion|soldier|attack/.test(txt)) return '⚓';
  if (/fish|fishing|ocean|boat|canoe|outrigger|sail|voyage|navigate/.test(txt)) return '⛵';
  if (/sunset|sunrise|rainbow|sky|star|cloud|weather|rain|wind/.test(txt)) return '🌈';
  if (/surf|wave|barrel|pipeline|wipeout|gnarly|stoked|hang ten|goofy|localism|duke|kahanamoku/.test(txt)) return '🏄';
  if (/island|oahu|maui|kauai|big island|lanai|molokai|hawaii|honolulu/.test(txt)) return '🏝️';
  if (/history|ancient|tradition|legend|myth|spirit|mana|kapu|heiau|temple|god|goddess/.test(txt)) return '📜';
  return '📖';
}

// 自动分类：根据词条内容和说明匹配最合适的类别
function autoClassify(word: string, explanation: string, _type: 'culture' | 'travel'): DictCategory {
  // 旅途词汇统一归旅行用语
  if (_type === 'travel') return '旅行用语';
  const txt = (word + ' ' + explanation).toLowerCase();
  if (/aloha|mahalo|ohana|hui\b|pau\b|kapu|wahine|kane|keiki|kokua|shaka|slippah|lanai|e komo|a hui|howzit|talk story|pidgin|da kine|pau hana|mauka|makai|haka|talofa/.test(txt)) return '夏威夷语';
  if (/drink|cocktail|mai tai|blue hawaii|lava flow|pog|beer|wine|juice|coffee|kona|poke|spam|malasada|loco moco|saimin|manapua|pig|kalua|poi|haupia|shave ice|dessert|nut|macadamia|li hing|appetizer|savory|spicy|sweet|leftovers|main course|ingredient|medium|ripe|bartender|cheers|refill|rocks|mocktail|happy hour|tip|check please|table for/.test(txt)) return '美食饮品';
  if (/waikiki|honolulu|diamond head|kilauea|mauna kea|haleakala|north shore|hanauma bay|pearl harbor|kualoa|iolani|byodo|polynesian|road to hana|waimea|napali|lanikai|pipeline|barrel|ocean view|shore|beach|bay|coast|island|oahu|maui|kauai|reef|horizon|landmark|direction|distance|shortcut|nearby|gas station|parking|lobby|balcony|spacious|cozy|room service|wake up|information desk|terminal|gate|platform|customs|duty.free/.test(txt)) return '地点地标';
  if (/hula|luau|lei\b|pele|mana|kahuna|imu|poi\b|lomi|surf|ukulele|slack key|merrie monarch|iz\b|israel|fire knife|outrigger|canoe|snorkel|sunset sail|humpback|whale|honu|nene|snorkeling|dive|paddle|float|drift|swell|tide|forecast|breeze|drizzle|downpour|overcast|scorching|mild|humid|shade|glare|tan|sunset|rainbow|bloom|lush|barren|fresh|monstera|plumeria|hibiscus|tuberose|maile|bird of paradise|kukui|lei/.test(txt)) return '文化传统';
  if (/surf|pipeline|barrel|wipeout|gnarly|stoked|hang ten|goofy|localism|duke|kahanamoku|wave|swell|tide|snorkel|dive|paddle|outrigger/.test(txt)) return '冲浪海洋';
  if (/king|queen|royal|palace|kamehameha|liliuokalani|chief|kahuna|heiau|temple|pele|maui\b|duke|daniel|inouye|442nd|uss|arizona|pearl harbor|war|military|regiment|battalion|soldier|attack/.test(txt)) return '历史人物';
  if (/shirt|muumuu|holoku|palaka|dress|fashion|aloha shirt|jewelry|shell|bracelet|heirloom|momi|pearl|puka|niihau|cowrie|pohaku|necklace|gold|local made|handmade|size|try on|fitting room|bargain|discount|expensive|affordable|credit card|cash|receipt|refund|deposit/.test(txt)) return '服饰工艺';
  if (/honu|nene|humpback|whale|reef|coral|plumeria|hibiscus|tuberose|maile|monstera|bird of paradise|kukui|lava|volcano|rainbow|bloom|lush|barren|fresh|ocean|sea|wave|beach|bay|coast|water|fish|boat/.test(txt)) return '自然生态';
  return '文化传统'; // 兜底
}

async function dictLookup(word: string): Promise<{ phonetic: string; audio: string } | null> {
  try {
    const res = await fetch(`/api/dict/lookup?word=${encodeURIComponent(word)}`);
    if (!res.ok) return null;
    const data = await res.json();
    return {
      phonetic: data.phonetic || '',
      audio: data.audio || '',
    };
  } catch { return null; }
}

async function aiOptimizeEntry(entry: { word: string; translation: string; explanation: string }): Promise<{ translation: string; explanation: string; tags: string[] } | null> {
  const cfg = getApiConfig();
  if (!cfg) return null;
  const prompt = `你是夏威夷文化词典编辑。优化这个词条：
1. translation：中文释义保持简洁准确。太短(1-2字)补到3-8字。
2. explanation：文化说明限制50-120字。太长精简，太短补充。
3. tags：选1-3个：[夏威夷语, Pidgin英语, 英语, 饮品, 美食, 自然, 植物, 艺术, 历史, 服饰, 珠宝, 旅行, 航海, 冲浪, 地名, 俚语, 健康, 人名]

回复JSON：{"translation":"...","explanation":"...","tags":["..."]}`;
  try {
    const res = await fetch(cfg.endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${cfg.apiKey}` },
      body: JSON.stringify({
        model: cfg.model,
        messages: [
          { role: 'system', content: prompt },
          { role: 'user', content: `词条：${entry.word}\n翻译：${entry.translation || '(无)'}\n说明：${entry.explanation || '(无)'}` },
        ],
        temperature: 0.6, max_tokens: 600,
      }),
      signal: AbortSignal.timeout(30000),
    });
    if (!res.ok) return null;
    const data = await res.json();
    const text = data.choices?.[0]?.message?.content?.trim();
    if (!text) return null;
    const m = text.match(/\{[\s\S]*\}/);
    return m ? JSON.parse(m[0]) : null;
  } catch { return null; }
}

export const DictionaryPage: React.FC<Props> = ({ data, onChange }) => {
  const [selected, setSelected] = useState<DictionaryEntry | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'culture' | 'travel'>('all');
  const [aiProgress, setAiProgress] = useState<{ done: number; total: number } | null>(null);

  const handleAiOptimize = async () => {
    const cfg = getApiConfig();
    if (!cfg) { alert('请先在 ⚙️ API 设置中配置 API Key'); return; }
    const toProcess = dict.filter(e => !e.translation || /^[a-zA-Z\s]+$/.test(e.translation));
    if (toProcess.length === 0) { alert('所有词条释义正常，无需优化。'); return; }
    if (!confirm(`将用 AI 优化 ${toProcess.length} 个词条（释义+说明），确定？`)) return;

    setAiProgress({ done: 0, total: toProcess.length });
    const BATCH = 3;  // DeepSeek 免费版并发有限，批次小一点但稳定
    const updated = [...dict];
    for (let i = 0; i < toProcess.length; i += BATCH) {
      const slice = toProcess.slice(i, i + BATCH);
      // 串行排队发，避免 DeepSeek 限流 429
      const results: any[] = [];
      for (const e of slice) {
        results.push(await aiOptimizeEntry(e));
      }
      slice.forEach((e, j) => {
        const r = results[j];
        if (r) {
          const idx = updated.findIndex(x => x.id === e.id);
          if (idx >= 0) {
            updated[idx] = { ...updated[idx], translation: r.translation, explanation: r.explanation };
          }
        }
      });
      setAiProgress({ done: Math.min(i + BATCH, toProcess.length), total: toProcess.length });
    }
    onChange(updated);
    setAiProgress(null);
  };
  const dict = useMemo(() => (data.dictionary || []).filter(e => !/^[一-鿿\s·]+$/.test(e.word)), [data.dictionary]);
  useEffect(() => {
    const cleaned = (data.dictionary || []).filter(e => !/^[一-鿿\s·]+$/.test(e.word));
    if (cleaned.length < (data.dictionary || []).length) onChange(cleaned);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // 首次打开且词典为空时自动生成
  useEffect(() => {
    if (dict.length === 0) {
      const entries = autoGenerate(data);
      if (entries.length > 0) onChange(entries);
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const toggleCheck = (id: string) => {
    setSelectedIds(prev => { const next = new Set(prev); next.has(id) ? next.delete(id) : next.add(id); return next; });
  };
  const selectAll = () => setSelectedIds(new Set(filtered.map(e => e.id)));
  const deselectAll = () => setSelectedIds(new Set());
  const batchDel = () => {
    if (selectedIds.size === 0) return;
    if (confirm(`删除选中的 ${selectedIds.size} 个词条？`)) {
      onChange(dict.filter(e => !selectedIds.has(e.id)));
      setSelectedIds(new Set());
    }
  };

  // 旧数据迁移：补 type 字段
  const dictWithType = useMemo(() => dict.map(e => e.type ? e : { ...e, type: 'culture' as const }), [dict]);
  useEffect(() => {
    const needsMigration = dict.some(e => !e.type);
    if (needsMigration) onChange(dict.map(e => e.type ? e : { ...e, type: 'culture' as const }));
  }, []); // eslint-disable-line

  // 旧数据迁移：补 category / npcIds / bonusHint 字段
  useEffect(() => {
    const needsCategory = dict.some(e => !e.category);
    if (needsCategory) {
      onChange(dict.map(e => ({
        ...e,
        category: e.category || autoClassify(e.word, e.explanation, e.type || 'culture'),
        npcIds: e.npcIds || [],
        bonusHint: e.bonusHint || '',
      })));
    }
  }, []); // eslint-disable-line

  const filtered = useMemo(() => {
    let list = dictWithType;
    if (typeFilter !== 'all') list = list.filter(e => e.type === typeFilter);
    if (!search) return list;
    const q = search.toLowerCase();
    return list.filter(e =>
      e.word.toLowerCase().includes(q) ||
      e.translation.toLowerCase().includes(q) ||
      e.explanation.toLowerCase().includes(q)
    );
  }, [dictWithType, search, typeFilter]);

  const add = () => {
    const word = prompt('输入要添加的英文单词：');
    if (!word || !word.trim()) return;
    lookupAndAdd(word.trim(), dict, onChange);
  };

  const update = (e: DictionaryEntry) => {
    onChange(dict.map(x => x.id === e.id ? e : x));
    setSelected(e);
  };

  const del = (id: string) => {
    if (confirm('删除此词条？')) {
      onChange(dict.filter(e => e.id !== id));
      if (selected?.id === id) setSelected(null);
    }
  };

  const handleAutoGenerate = () => {
    const newEntries = autoGenerate(data);
    if (newEntries.length === 0) {
      alert('没有发现新词条，所有可能的词条已存在。');
      return;
    }
    if (confirm(`发现 ${newEntries.length} 个新词条，要加入词典吗？\n\n${newEntries.map(e => e.word).join('、')}`)) {
      onChange([...dict, ...newEntries]);
    }
  };

  return (
    <div style={{ display: 'flex', flex: 1, minHeight: 0, minWidth: 0, overflow: 'hidden' }}>
      <div className="main-content">
        <div className="main-scroll">
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
            <h3 style={{ fontSize: 15, color: 'var(--title)' }}>📚 旅行词典 ({dict.length})</h3>
            <div style={{ display: 'flex', gap: 6 }}>
              <select value={typeFilter} onChange={e => setTypeFilter(e.target.value as any)}
                style={{ padding:'4px 8px',border:'1px solid var(--border)',borderRadius:8,fontSize:11,color:'#666' }}>
                <option value="all">全部</option>
                <option value="culture">🌺 文化词</option>
                <option value="travel">📖 旅途词汇</option>
              </select>
              <input value={search} onChange={e => setSearch(e.target.value)}
                placeholder="搜索词条…" style={{ padding: '4px 10px', border: '1px solid var(--border)', borderRadius: 8, fontSize: 12, width: 140 }} />
              {aiProgress ? (
                <span style={{ fontSize:11, color:'#FF69B4', display:'inline-flex',alignItems:'center',gap:6 }}>
                  <span style={{ display:'inline-block',width:16,height:16,borderRadius:'50%',border:'2px solid var(--clr-scene)',borderTopColor:'transparent',animation:'spin .6s linear infinite' }} />
                  处理中… {aiProgress.done}/{aiProgress.total}
                  <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
                </span>
              ) : (
                <>
                  <button className="btn btn-pri btn-sm" onClick={async () => {
                    const needLookup = dict.filter(e => !e.phonetic);
                    if (needLookup.length === 0) { alert('所有词条已有音标'); return; }
                    if (!confirm(`将查询 ${needLookup.length} 个词条的音标和释义，确定？`)) return;
                    setAiProgress({ done: 0, total: needLookup.length });
                    const updated = [...dict];
                    for (let i = 0; i < needLookup.length; i += 2) {
                      const slice = needLookup.slice(i, i + 2);
                      const results = await Promise.all(slice.map(e => dictLookup(e.word)));
                      slice.forEach((e, j) => {
                        const r = results[j];
                        if (r) {
                          const idx = updated.findIndex(x => x.id === e.id);
                          if (idx >= 0) {
                            updated[idx] = {
                              ...updated[idx],
                              phonetic: r.phonetic || updated[idx].phonetic,
                              audio: r.audio || updated[idx].audio,
                            };
                          }
                        }
                      });
                      setAiProgress({ done: Math.min(i + 2, needLookup.length), total: needLookup.length });
                    }
                    onChange(updated);
                    setAiProgress(null);
                  }}>📖 批量查词典</button>
                  <button className="btn btn-pri btn-sm" onClick={async () => {
                    const needTrim = dict.filter(e => e.explanation && e.explanation.length > 100);
                    if (needTrim.length === 0) { alert('所有词条说明都在100字以内'); return; }
                    if (!confirm(`${needTrim.length} 个词条说明超过100字，AI 精简到60-100字？\n（释义、标签不变）`)) return;
                    setAiProgress({ done: 0, total: needTrim.length });
                    const updated = [...dict];
                    for (let i = 0; i < needTrim.length; i += 5) {
                      const slice = needTrim.slice(i, i + 5);
                      // 逐个发，避免 DeepSeek 限流
                      const results: any[] = [];
                      for (const e of slice) {
                        try {
                          const cfg = getApiConfig();
                          if (!cfg) { results.push(null); continue; }
                          const res = await fetch(cfg.endpoint, {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${cfg.apiKey}` },
                            body: JSON.stringify({
                              model: cfg.model,
                              messages: [
                                { role: 'system', content: '将以下文化说明精简到60-100字，保留最有趣的核心信息。只返回精简后的文本，不要加任何引号或标记。' },
                                { role: 'user', content: e.explanation },
                              ],
                              temperature: 0.4, max_tokens: 300,
                            }),
                            signal: AbortSignal.timeout(20000),
                          });
                          if (!res.ok) { results.push(null); continue; }
                          const data = await res.json();
                          const text = data.choices?.[0]?.message?.content?.trim();
                          results.push(text || null);
                        } catch { results.push(null); }
                      }
                      slice.forEach((e, j) => {
                        if (results[j]) {
                          const idx = updated.findIndex(x => x.id === e.id);
                          if (idx >= 0) updated[idx] = { ...updated[idx], explanation: results[j]! };
                        }
                      });
                      setAiProgress({ done: Math.min(i + 5, needTrim.length), total: needTrim.length });
                    }
                    onChange(updated);
                    setAiProgress(null);
                  }}>✂️ 精简说明</button>
                  <button className="btn btn-ghost btn-sm" onClick={async () => {
                    const needAudio = dict.filter(e => e.audio && !e.audio.startsWith('/api/'));
                    if (needAudio.length === 0) { alert('所有音频已缓存'); return; }
                    if (!confirm(`将预下载 ${needAudio.length} 个音频文件到本地，确定？`)) return;
                    setAiProgress({ done: 0, total: needAudio.length });
                    for (let i = 0; i < needAudio.length; i++) {
                      const e = needAudio[i];
                      try { await fetch(`/api/dict/audio?url=${encodeURIComponent(e.audio)}`); } catch { /* ignore */ }
                      setAiProgress({ done: i + 1, total: needAudio.length });
                    }
                    setAiProgress(null);
                    alert('全部音频已缓存到本地');
                  }}>📥 预下载全部发音</button>
                  <button className="btn btn-pri btn-sm" onClick={handleAiOptimize}>🤖 AI 优化</button>
                  <button className="btn btn-pri btn-sm" onClick={async () => {
                    if (!confirm('将导入旅行场景词汇（机场/酒吧/海滩/购物…），约160词，中文释义已内置。导入后自动补音标。继续？')) return;
                    try {
                      const res = await fetch('/data/travel-vocab.json');
                      const vocab: Record<string, Record<string, string>> = await res.json();
                      const existing = new Set(dict.map(e => e.word.toLowerCase()));
                      let newEntries: DictionaryEntry[] = [...dict];
                      let added: string[] = [];
                      Object.entries(vocab).forEach(([scene, words]) => {
                        Object.entries(words).forEach(([word, translation]) => {
                          if (!existing.has(word.toLowerCase())) {
                            existing.add(word.toLowerCase());
                            newEntries.push({
                              id: idGen('dict'),
                              word,
                              translation,
                              phonetic: '',
                              audio: '',
                              explanation: '',
                              source: '旅行词汇',
                              tags: [],
                              type: 'travel',
                              category: '旅行用语',
                              npcIds: [],
                              bonusHint: '',
                            });
                            added.push(word);
                          }
                        });
                      });
                      if (added.length === 0) { alert('所有词汇已存在'); return; }
                      onChange(newEntries);
                      // 自动补音标
                      setAiProgress({ done: 0, total: added.length });
                      for (let i = 0; i < added.length; i += 10) {
                        const slice = added.slice(i, i + 10);
                        const results = await Promise.all(slice.map(w => dictLookup(w)));
                        newEntries = newEntries.map(e => {
                          const idx = slice.indexOf(e.word);
                          if (idx >= 0 && results[idx]) {
                            return { ...e, phonetic: results[idx]!.phonetic, audio: results[idx]!.audio };
                          }
                          return e;
                        });
                        setAiProgress({ done: Math.min(i + 2, added.length), total: added.length });
                      }
                      onChange(newEntries);
                      setAiProgress(null);
                    } catch (e) { alert('导入失败：' + (e as Error).message); setAiProgress(null); }
                  }}>📥 导入旅途词汇</button>
                  <button className="btn btn-ghost btn-sm" onClick={() => {
                    const cultureEntries = Object.entries(CULTURE_DATA);
                    let fixed = 0;
                    const updated = dict.map(e => {
                      if (e.type !== 'culture') return e;
                      const info = cultureEntries.find(([w]) => w.toLowerCase() === e.word.toLowerCase());
                      if (info && !/[一-鿿]/.test(e.translation)) {
                        fixed++;
                        return { ...e, translation: info[1].translation };
                      }
                      return e;
                    });
                    if (fixed === 0) { alert('所有文化词释义正常'); return; }
                    onChange(updated);
                    alert(`已修复 ${fixed} 个文化词释义`);
                  }}>🩹 修复文化词释义</button>
                  <button className="btn btn-pri btn-sm" onClick={handleAutoGenerate}>📋 自动生成</button>
                  <button className="btn btn-pri btn-sm" onClick={add}>+ 手动添加</button>
                </>
              )}
              <button className="btn btn-ghost btn-sm" onClick={selectAll}>全选</button>
              <button className="btn btn-ghost btn-sm" onClick={deselectAll}>取消</button>
              {selectedIds.size > 0 && (
                <button className="btn btn-danger btn-sm" onClick={batchDel}>🗑 删{selectedIds.size}个</button>
              )}
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 16 }}>
            {filtered.map(e => {
              const checked = selectedIds.has(e.id);
              return (
              <div key={e.id} onClick={() => setSelected(e)}
                className={`dict-page-card${e.type === 'travel' ? ' is-travel' : ''}`}>
                {/* 关闭 & 选择 */}
                <div style={{ position:'absolute', top:10, right:14, display:'flex', gap:6, alignItems:'center', zIndex:2 }}>
                  <input type="checkbox" checked={checked}
                    onChange={ev => { ev.stopPropagation(); toggleCheck(e.id); }}
                    onClick={ev => ev.stopPropagation()}
                    style={{ accentColor:'#FF69B4', cursor:'pointer', transform:'scale(1.1)' }} />
                  <span onClick={ev => { ev.stopPropagation(); del(e.id); }}
                    className="dict-card-close-btn">✕</span>
                </div>
                {/* Header */}
                <span className="dict-card-kicker">{getWordIcon(e)} Travel Dictionary</span>
                {/* Word */}
                <div className="dict-card-word" style={{ marginTop:4 }}>{e.word}</div>
                {e.phonetic && <div className="dict-card-pron">{e.phonetic}</div>}
                {e.translation && (
                  <div className="dict-card-def">{e.translation}</div>
                )}
                {/* Culture Note — 仅文化词 */}
                {e.type === 'culture' && e.explanation && (
                  <div className="dict-card-culture">
                    <div className="dict-card-culture-label">💡 Culture Note</div>
                    <div className="dict-card-culture-text">
                      {e.explanation.slice(0, 120)}{e.explanation.length > 120 ? '…' : ''}
                    </div>
                  </div>
                )}
                {/* Footer */}
                <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginTop:'auto', paddingTop:8 }}>
                  <div style={{ display:'flex', gap:4, flexWrap:'wrap' }}>
                    <span className={`dict-card-badge ${e.type === 'culture' ? 'dict-card-badge-culture' : 'dict-card-badge-travel'}`}>
                      {e.type === 'culture' ? '🌺 文化词' : '📖 旅途词汇'}
                    </span>
                    {e.category && (
                      <span className="dict-card-badge" style={{ background:'var(--clr-scene-bg)', color:'var(--clr-scene-deep)', fontWeight:500 }}>
                        {(DICT_CATEGORIES.find(c => c.value === e.category))?.icon || '📖'} {e.category}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
            })}
          </div>
        </div>
      </div>
      <PropertyPanel title={selected ? `编辑：${selected.word}` : '词条属性'}>
        {selected && (
          <div>
            <div className="fg">
              <label>类型</label>
              <select value={selected.type || 'culture'} onChange={e => update({ ...selected, type: e.target.value as 'culture' | 'travel' })}
                style={{ width:'100%',padding:'4px 8px',border:'1px solid var(--border)',borderRadius:8,fontSize:12 }}>
                <option value="culture">🌺 文化词</option>
                <option value="travel">📖 旅途词汇</option>
              </select>
            </div>
            {selected.type === 'culture' && (
              <div className="fg">
                <label>分类</label>
                <select value={selected.category || '文化传统'} onChange={e => update({ ...selected, category: e.target.value as DictCategory })}
                  style={{ width:'100%',padding:'4px 8px',border:'1px solid var(--border)',borderRadius:8,fontSize:12 }}>
                  {DICT_CATEGORIES.map(c => (
                    <option key={c.value} value={c.value}>{c.icon} {c.label}</option>
                  ))}
                </select>
              </div>
            )}
            <div className="fg"><label>词语</label><input value={selected.word} onChange={e => update({ ...selected, word: e.target.value })} /></div>
            <div className="fg">
              <label>音标</label>
              <span style={{ display:'block',padding:'4px 10px',fontSize:13,color:selected.phonetic?'#BE185D':'#ccc',border:'1px solid var(--border)',borderRadius:8,minHeight:28,lineHeight:'18px' }}>
                {selected.phonetic || '（点右侧 查词典 自动获取）'}
              </span>
            </div>
            <div className="fg">
              <label>释义</label>
              <div style={{ display:'flex', gap:4 }}>
                <input value={selected.translation} onChange={e => update({ ...selected, translation: e.target.value })} style={{ flex:1 }} />
                <button className="btn btn-ghost btn-sm" style={{ flexShrink:0 }} onClick={async () => {
                  const lookup = await dictLookup(selected.word);
                  if (lookup && lookup.phonetic) {
                    update({ ...selected, phonetic: lookup.phonetic || selected.phonetic, audio: lookup.audio || selected.audio });
                  } else {
                    alert('词典未收录此词');
                  }
                }}>📖 查词典</button>
              </div>
            </div>
            {selected.type !== 'travel' && (
              <div className="fg"><label>文化说明 <span style={{color:'#999',fontSize:9}}>(自己写)</span></label><textarea value={selected.explanation} onChange={e => update({ ...selected, explanation: e.target.value })} style={{ minHeight: 80 }} /></div>
            )}
          </div>
        )}
      </PropertyPanel>
    </div>
  );
};
