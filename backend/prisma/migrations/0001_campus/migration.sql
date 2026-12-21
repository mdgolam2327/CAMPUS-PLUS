CREATE SCHEMA IF NOT EXISTS campus_demo_v1;
SET LOCAL search_path TO campus_demo_v1;
CREATE TABLE runtime (
  id integer NOT NULL PRIMARY KEY,
  marker text NOT NULL,
  generation text NOT NULL,
  elapsed integer NOT NULL,
  rev integer NOT NULL,
  next_id integer NOT NULL,
  CHECK (id=1 AND elapsed>=0)
);
CREATE TABLE campus (
  id integer NOT NULL PRIMARY KEY,
  college text NOT NULL,
  name text NOT NULL
);
CREATE TABLE pickup_point (
  id integer NOT NULL PRIMARY KEY,
  campus integer NOT NULL REFERENCES campus(id) ON DELETE RESTRICT,
  name text NOT NULL,
  UNIQUE (campus,name)
);
CREATE TABLE kitchen (
  id integer NOT NULL PRIMARY KEY,
  name text NOT NULL,
  rating double precision NOT NULL,
  cuisine text NOT NULL,
  capacity integer NOT NULL,
  prep integer NOT NULL,
  pass boolean NOT NULL,
  cost integer NOT NULL,
  CHECK (capacity>0 AND cost>=0 AND rating BETWEEN 0 AND 5)
);
CREATE TABLE home_chef (
  id integer NOT NULL PRIMARY KEY,
  kitchen integer NOT NULL REFERENCES kitchen(id) ON DELETE RESTRICT,
  chef text NOT NULL,
  city text NOT NULL,
  portrait integer NOT NULL,
  story text NOT NULL,
  reviews jsonb NOT NULL,
  UNIQUE (kitchen)
);
CREATE TABLE category (
  id integer NOT NULL PRIMARY KEY,
  name text NOT NULL,
  UNIQUE (name)
);
CREATE TABLE menu_item (
  id integer NOT NULL PRIMARY KEY,
  kitchen integer NOT NULL REFERENCES kitchen(id) ON DELETE RESTRICT,
  category integer NOT NULL REFERENCES category(id) ON DELETE RESTRICT,
  name text NOT NULL,
  price integer NOT NULL,
  original integer NOT NULL,
  image integer NOT NULL,
  veg boolean NOT NULL,
  eligible boolean NOT NULL,
  ingredients text NOT NULL,
  allergens text NOT NULL,
  available boolean NOT NULL,
  CHECK (price>=0 AND original>=price)
);
CREATE INDEX menu_item_kitchen_available_idx ON menu_item (kitchen,available);
CREATE TABLE account (
  id integer NOT NULL PRIMARY KEY,
  handle text NOT NULL,
  role text NOT NULL,
  kitchen integer REFERENCES kitchen(id) ON DELETE RESTRICT,
  demo boolean NOT NULL,
  pass_hash text,
  CHECK (role IN ('STUDENT','RESTAURANT','HOME_CHEF','ADMIN') AND ((role IN ('RESTAURANT','HOME_CHEF'))=(kitchen IS NOT NULL)) AND (demo OR pass_hash IS NOT NULL)),
  UNIQUE (handle)
);
CREATE TABLE student (
  id integer NOT NULL PRIMARY KEY,
  owner integer NOT NULL REFERENCES account(id) ON DELETE RESTRICT,
  name text NOT NULL,
  campus integer NOT NULL REFERENCES campus(id) ON DELETE RESTRICT,
  point integer NOT NULL REFERENCES pickup_point(id) ON DELETE RESTRICT,
  residence text NOT NULL,
  diet text NOT NULL,
  budget integer NOT NULL,
  language text NOT NULL,
  CHECK (budget>=0),
  UNIQUE (owner)
);
CREATE TABLE preference (
  id serial NOT NULL PRIMARY KEY,
  owner integer NOT NULL REFERENCES account(id) ON DELETE RESTRICT,
  cuisine text NOT NULL,
  UNIQUE (owner,cuisine)
);
CREATE TABLE favorite (
  id serial NOT NULL PRIMARY KEY,
  owner integer NOT NULL REFERENCES account(id) ON DELETE RESTRICT,
  item integer NOT NULL REFERENCES menu_item(id) ON DELETE RESTRICT,
  UNIQUE (owner,item)
);
CREATE TABLE follower (
  id serial NOT NULL PRIMARY KEY,
  owner integer NOT NULL REFERENCES account(id) ON DELETE RESTRICT,
  kitchen integer NOT NULL REFERENCES kitchen(id) ON DELETE RESTRICT,
  UNIQUE (owner,kitchen)
);
CREATE TABLE plan (
  id integer NOT NULL PRIMARY KEY,
  name text NOT NULL,
  price integer NOT NULL,
  meals integer NOT NULL,
  active boolean NOT NULL,
  CHECK (price>0 AND meals>0)
);
CREATE TABLE subscription (
  id integer NOT NULL PRIMARY KEY,
  owner integer NOT NULL REFERENCES account(id) ON DELETE RESTRICT,
  plan integer NOT NULL REFERENCES plan(id) ON DELETE RESTRICT,
  balance integer NOT NULL,
  expires integer NOT NULL,
  paused integer,
  version integer NOT NULL,
  CHECK (balance>=0),
  UNIQUE (owner)
);
CREATE TABLE drop_group (
  id integer NOT NULL PRIMARY KEY,
  campus integer NOT NULL REFERENCES campus(id) ON DELETE RESTRICT,
  point integer NOT NULL REFERENCES pickup_point(id) ON DELETE RESTRICT,
  kitchen integer NOT NULL REFERENCES kitchen(id) ON DELETE RESTRICT,
  slot integer NOT NULL,
  cutoff integer NOT NULL,
  capacity integer NOT NULL,
  peers integer NOT NULL,
  CHECK (peers>=0 AND capacity>=peers AND cutoff<slot),
  UNIQUE (kitchen,campus,point,slot)
);
CREATE INDEX drop_group_campus_cutoff_idx ON drop_group (campus,cutoff);
CREATE TABLE drop_member (
  id serial NOT NULL PRIMARY KEY,
  group_id integer NOT NULL REFERENCES drop_group(id) ON DELETE RESTRICT,
  owner integer NOT NULL REFERENCES account(id) ON DELETE RESTRICT,
  paid boolean NOT NULL,
  UNIQUE (group_id,owner)
);
CREATE TABLE demand (
  id integer NOT NULL PRIMARY KEY,
  creator integer REFERENCES account(id) ON DELETE RESTRICT,
  food text NOT NULL,
  cuisine text NOT NULL,
  max_price integer NOT NULL,
  min_count integer NOT NULL,
  max_count integer NOT NULL,
  campus integer NOT NULL REFERENCES campus(id) ON DELETE RESTRICT,
  point integer NOT NULL REFERENCES pickup_point(id) ON DELETE RESTRICT,
  slot integer NOT NULL,
  deadline integer NOT NULL,
  peers integer NOT NULL,
  committed integer NOT NULL,
  status text NOT NULL,
  CHECK (max_price>0 AND min_count>=2 AND max_count>=min_count AND peers BETWEEN 0 AND max_count AND committed BETWEEN 0 AND peers AND deadline<slot AND status IN ('OPEN','SELECTED','EXPIRED','CANCELLED'))
);
CREATE INDEX demand_campus_deadline_idx ON demand (campus,deadline);
CREATE TABLE bid (
  id integer NOT NULL PRIMARY KEY,
  demand integer NOT NULL REFERENCES demand(id) ON DELETE RESTRICT,
  item integer NOT NULL REFERENCES menu_item(id) ON DELETE RESTRICT,
  kitchen integer NOT NULL REFERENCES kitchen(id) ON DELETE RESTRICT,
  price integer NOT NULL,
  minimum integer NOT NULL,
  portions integer NOT NULL,
  expires integer NOT NULL,
  active boolean NOT NULL,
  selected boolean NOT NULL,
  CHECK (price>0 AND portions>=minimum AND minimum>0)
);
CREATE INDEX bid_demand_active_idx ON bid (demand,active);
CREATE INDEX bid_kitchen_idx ON bid (kitchen);
CREATE TABLE demand_member (
  id serial NOT NULL PRIMARY KEY,
  demand integer NOT NULL REFERENCES demand(id) ON DELETE RESTRICT,
  owner integer NOT NULL REFERENCES account(id) ON DELETE RESTRICT,
  bid integer REFERENCES bid(id) ON DELETE RESTRICT,
  paid boolean NOT NULL,
  UNIQUE (demand,owner)
);
CREATE TABLE reverse_request (
  id serial NOT NULL PRIMARY KEY,
  owner integer NOT NULL REFERENCES account(id) ON DELETE RESTRICT,
  campus integer NOT NULL REFERENCES campus(id) ON DELETE RESTRICT,
  prompt text NOT NULL,
  criteria jsonb NOT NULL,
  budget integer NOT NULL,
  created integer NOT NULL,
  CHECK (budget>0)
);
CREATE INDEX reverse_request_owner_created_idx ON reverse_request (owner,created);
CREATE TABLE reverse_offer (
  id serial NOT NULL PRIMARY KEY,
  request integer NOT NULL REFERENCES reverse_request(id) ON DELETE RESTRICT,
  item integer NOT NULL REFERENCES menu_item(id) ON DELETE RESTRICT,
  total integer NOT NULL,
  expires integer NOT NULL,
  CHECK (total>=0),
  UNIQUE (request,item)
);
CREATE TABLE cart (
  id integer NOT NULL PRIMARY KEY,
  owner integer NOT NULL REFERENCES account(id) ON DELETE RESTRICT,
  campus integer NOT NULL REFERENCES campus(id) ON DELETE RESTRICT,
  point integer NOT NULL REFERENCES pickup_point(id) ON DELETE RESTRICT,
  slot integer NOT NULL,
  method text NOT NULL,
  note text NOT NULL,
  frequency text NOT NULL,
  service text NOT NULL,
  drop_id integer REFERENCES drop_group(id) ON DELETE RESTRICT,
  bid_id integer REFERENCES bid(id) ON DELETE RESTRICT,
  max_total integer,
  expires integer,
  schedule_id integer,
  UNIQUE (owner)
);
CREATE TABLE cart_item (
  id serial NOT NULL PRIMARY KEY,
  cart integer NOT NULL REFERENCES cart(id) ON DELETE RESTRICT,
  item integer NOT NULL REFERENCES menu_item(id) ON DELETE RESTRICT,
  quantity integer NOT NULL,
  CHECK (quantity BETWEEN 1 AND 10),
  UNIQUE (cart,item)
);
CREATE TABLE meal_order (
  id integer NOT NULL PRIMARY KEY,
  owner integer NOT NULL REFERENCES account(id) ON DELETE RESTRICT,
  kitchen integer NOT NULL REFERENCES kitchen(id) ON DELETE RESTRICT,
  campus integer NOT NULL REFERENCES campus(id) ON DELETE RESTRICT,
  point integer NOT NULL REFERENCES pickup_point(id) ON DELETE RESTRICT,
  slot integer NOT NULL,
  note text NOT NULL,
  frequency text NOT NULL,
  service text NOT NULL,
  drop_id integer REFERENCES drop_group(id) ON DELETE RESTRICT,
  bid_id integer REFERENCES bid(id) ON DELETE RESTRICT,
  stage integer NOT NULL,
  placed integer NOT NULL,
  updated integer NOT NULL,
  sample boolean NOT NULL,
  subtotal integer NOT NULL,
  discount integer NOT NULL,
  fee integer NOT NULL,
  credit integer NOT NULL,
  savings integer NOT NULL,
  participants integer NOT NULL,
  pass_ok boolean NOT NULL,
  CHECK (stage BETWEEN 0 AND 7 AND subtotal>=discount AND discount>=0 AND credit>=0 AND fee>=0 AND participants>=0)
);
CREATE INDEX meal_order_owner_placed_idx ON meal_order (owner,placed);
CREATE INDEX meal_order_kitchen_slot_stage_idx ON meal_order (kitchen,slot,stage);
CREATE INDEX meal_order_campus_placed_idx ON meal_order (campus,placed);
CREATE TABLE order_item (
  id serial NOT NULL PRIMARY KEY,
  order_id integer NOT NULL REFERENCES meal_order(id) ON DELETE RESTRICT,
  item integer NOT NULL REFERENCES menu_item(id) ON DELETE RESTRICT,
  quantity integer NOT NULL,
  unit_price integer NOT NULL,
  CHECK (quantity BETWEEN 1 AND 10 AND unit_price>=0),
  UNIQUE (order_id,item)
);
CREATE TABLE payment (
  id serial NOT NULL PRIMARY KEY,
  order_id integer NOT NULL REFERENCES meal_order(id) ON DELETE RESTRICT,
  method text NOT NULL,
  total integer NOT NULL,
  credits integer NOT NULL,
  refunded boolean NOT NULL,
  CHECK (total>=0 AND credits>=0 AND method IN ('FoodPass','UPI','Demo wallet')),
  UNIQUE (order_id)
);
CREATE TABLE schedule (
  id serial NOT NULL PRIMARY KEY,
  owner integer NOT NULL REFERENCES account(id) ON DELETE RESTRICT,
  order_id integer NOT NULL REFERENCES meal_order(id) ON DELETE RESTRICT,
  slot integer NOT NULL,
  UNIQUE (order_id)
);
CREATE TABLE batch (
  id serial NOT NULL PRIMARY KEY,
  order_id integer NOT NULL REFERENCES meal_order(id) ON DELETE RESTRICT,
  group_id integer REFERENCES drop_group(id) ON DELETE RESTRICT,
  stage integer NOT NULL,
  CHECK (stage BETWEEN 0 AND 7),
  UNIQUE (order_id)
);
CREATE TABLE pickup_token (
  id serial NOT NULL PRIMARY KEY,
  order_id integer NOT NULL REFERENCES meal_order(id) ON DELETE RESTRICT,
  proof text NOT NULL,
  expires integer NOT NULL,
  used boolean NOT NULL,
  UNIQUE (order_id),
  UNIQUE (proof)
);
CREATE TABLE transfer (
  id serial NOT NULL PRIMARY KEY,
  sender integer NOT NULL REFERENCES account(id) ON DELETE RESTRICT,
  recipient integer NOT NULL REFERENCES account(id) ON DELETE RESTRICT,
  created integer NOT NULL,
  CHECK (sender<>recipient)
);
CREATE TABLE ledger (
  id serial NOT NULL PRIMARY KEY,
  owner integer NOT NULL REFERENCES account(id) ON DELETE RESTRICT,
  delta integer NOT NULL,
  balance integer NOT NULL,
  reason text NOT NULL,
  order_id integer REFERENCES meal_order(id) ON DELETE RESTRICT,
  transfer_id integer REFERENCES transfer(id) ON DELETE RESTRICT,
  purchase_price integer,
  created integer NOT NULL,
  CHECK (balance>=0),
  UNIQUE (owner,order_id,reason)
);
CREATE INDEX ledger_owner_created_idx ON ledger (owner,created);
CREATE TABLE notification (
  id serial NOT NULL PRIMARY KEY,
  owner integer NOT NULL REFERENCES account(id) ON DELETE RESTRICT,
  message text NOT NULL,
  destination text NOT NULL,
  seen boolean NOT NULL
);
CREATE INDEX notification_owner_seen_idx ON notification (owner,seen);
CREATE TABLE review (
  id serial NOT NULL PRIMARY KEY,
  order_id integer NOT NULL REFERENCES meal_order(id) ON DELETE RESTRICT,
  stars integer NOT NULL,
  comment text NOT NULL,
  CHECK (stars BETWEEN 1 AND 5),
  UNIQUE (order_id)
);
CREATE TABLE audit_log (
  id serial NOT NULL PRIMARY KEY,
  actor integer REFERENCES account(id) ON DELETE RESTRICT,
  action text NOT NULL,
  revision integer NOT NULL,
  created integer NOT NULL
);
CREATE INDEX audit_log_actor_revision_idx ON audit_log (actor,revision);
CREATE TABLE receipt (
  id serial NOT NULL PRIMARY KEY,
  owner integer NOT NULL REFERENCES account(id) ON DELETE RESTRICT,
  request_key text NOT NULL,
  fingerprint text NOT NULL,
  result jsonb NOT NULL,
  UNIQUE (owner,request_key)
);
CREATE UNIQUE INDEX one_bid_per_kitchen ON bid(demand,kitchen) WHERE active;
CREATE UNIQUE INDEX one_winner ON bid(demand) WHERE selected;

