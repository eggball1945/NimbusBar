import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';

const TZ_LABELS = {
    'Asia/Jakarta': 'WIB',
    'Asia/Pontianak': 'WIB',
    'Asia/Makassar': 'WITA',
    'Asia/Jayapura': 'WIT',
};

function loadOpenBarSettings() {
    for (const dir of [
        `${GLib.get_home_dir()}/.local/share/gnome-shell/extensions/openbar@neuromorph/schemas`,
        '/usr/share/gnome-shell/extensions/openbar@neuromorph/schemas',
    ]) {
        try {
            if (!GLib.file_test(dir, GLib.FileTest.IS_DIR)) continue;
            const src = Gio.SettingsSchemaSource.new_from_directory(
                dir, Gio.SettingsSchemaSource.get_default(), false
            );
            const schema = src.lookup('org.gnome.shell.extensions.openbar', false);
            if (schema) return Gio.Settings.new_full(schema, null, null);
        } catch {}
    }
    return null;
}

function readRgb(settings, key, fallback) {
    try {
        const arr = settings.get_strv(key);
        if (arr?.length >= 3) {
            const rgb = arr.slice(0, 3).map((v) => Math.max(0, Math.min(255, Math.round(Number(v)))));
            if (rgb.every(Number.isFinite)) return rgb;
        }
    } catch {}
    return fallback;
}

function readNum(settings, key, fallback) {
    try {
        const v = settings.get_double(key);
        return Number.isFinite(v) ? v : fallback;
    } catch {
        try {
            const v = settings.get_int(key);
            return Number.isFinite(v) ? v : fallback;
        } catch {
            return fallback;
        }
    }
}

// Palet warna solid sesuai kondisi cuaca (tanpa biru, ungu, merah, atau gradasi)
function getWeatherPalette(iconType, isNight) {
    if (iconType === 'clear') {
        return isNight
            ? {
                bg: [28, 30, 28], border: [66, 68, 65], isDark: true,
                stageBg: '#232523', moonCutout: [0.137, 0.145, 0.137],
                badgeBg: '#3a3d38', badgeColor: '#ebd78c', btnBg: '#3c3f3a', btnColor: '#f5f5f1',
            }
            : {
                bg: [252, 245, 224], border: [226, 206, 154], isDark: false,
                stageBg: '#f6e9c6',
                badgeBg: '#f1e1b0', badgeColor: '#7a5206', btnBg: '#cc8e14', btnColor: '#ffffff',
            };
    }
    if (iconType === 'partly_cloudy') {
        return isNight
            ? {
                bg: [38, 40, 38], border: [74, 77, 74], isDark: true,
                stageBg: '#2f322f', moonCutout: [0.184, 0.196, 0.184],
                badgeBg: '#3e413e', badgeColor: '#e8e7e0', btnBg: '#4c4f4b', btnColor: '#ffffff',
            }
            : {
                bg: [243, 242, 236], border: [208, 207, 199], isDark: false,
                stageBg: '#e9e8e0',
                badgeBg: '#e2e1d8', badgeColor: '#3c3e3a', btnBg: '#52544e', btnColor: '#ffffff',
            };
    }
    if (iconType === 'cloudy') {
        return {
            bg: [216, 218, 214], border: [176, 179, 174], isDark: false,
            stageBg: '#cbceca',
            badgeBg: '#c2c5c0', badgeColor: '#2a2c29', btnBg: '#484a47', btnColor: '#ffffff',
        };
    }
    if (iconType === 'drizzle') {
        return {
            bg: [200, 203, 199], border: [162, 165, 160], isDark: false,
            stageBg: '#b8bcb7',
            badgeBg: '#aeb2ad', badgeColor: '#242624', btnBg: '#3f423f', btnColor: '#ffffff',
        };
    }
    if (iconType === 'rain') {
        return {
            bg: [58, 60, 58], border: [94, 97, 94], isDark: true,
            stageBg: '#303230',
            badgeBg: '#4c4f4c', badgeColor: '#eceee9', btnBg: '#242624', btnColor: '#ffffff',
        };
    }
    return {
        bg: [34, 36, 34], border: [88, 82, 54], isDark: true,
        stageBg: '#2a2c2a',
        badgeBg: '#4a4326', badgeColor: '#f0c419', btnBg: '#b88e10', btnColor: '#161716',
    };
}

function getPanelGlyph(iconType, isNight) {
    if (iconType === 'clear') return isNight ? '☾' : '☀';
    if (iconType === 'partly_cloudy') return isNight ? '☁' : '⛅';
    if (iconType === 'cloudy') return '☁';
    if (iconType === 'drizzle') return '🌦';
    if (iconType === 'rain') return '🌧';
    if (iconType === 'thunder') return '⛈';
    return '⛅';
}

const DartWeatherIndicator = GObject.registerClass(
class DartWeatherIndicator extends PanelMenu.Button {
    _init(extension) {
        super._init(0.5, 'Dart Weather');
        this._extension = extension;
        this._settings = extension.getSettings();
        this._binaryPath = `${extension.path}/bin/dart-weather`;

        this._currentCity = this._settings.get_string('default-city') || 'auto';
        this._timezone = 'Asia/Jakarta';
        this._weather = {
            city: 'Mendeteksi...', temperature: '--°', condition: 'Memuat...',
            iconType: 'partly_cloudy', isNight: false, isWindy: false,
            humidity: '--', windSpeed: '--', windKmh: 8,
        };
        this._palette = getWeatherPalette('partly_cloudy', false);

        this._phase = 0;
        this._cancellable = null;
        this._clockTimerId = null;
        this._weatherTimerId = null;
        this._animTimerId = null;
        this._settingsSignals = [];
        this._openBarSettings = loadOpenBarSettings();
        this._openBarSignalId = null;

        this._buildPanelButton();
        this._buildPopupCard();
        this._applyVisualStyle();
        this._bindSettings();

        if (this._openBarSettings) {
            this._openBarSignalId = this._openBarSettings.connect('changed', () => {
                if (this._settings.get_string('visual-style') === 'openbar') {
                    this._applyVisualStyle();
                }
            });
        }

        // Animasi Cairo aktif hanya saat popup terbuka agar CPU 0% saat tertutup
        this._openSignalId = this.menu.connect('open-state-changed', (_m, isOpen) => {
            if (isOpen) {
                this._startAnimationLoop();
                this._updateClock();
            } else {
                this._stopAnimationLoop();
            }
        });

        this._updateClock();
        this._clockTimerId = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, 1, () => {
            this._updateClock();
            return GLib.SOURCE_CONTINUE;
        });

        this._fetchWeather(this._currentCity, false);
        this._restartWeatherTimer();
    }

    _bindSettings() {
        const watch = (key, fn) => this._settingsSignals.push(
            this._settings.connect(`changed::${key}`, fn)
        );
        watch('default-city', () => this._fetchWeather(
            this._settings.get_string('default-city').trim() || 'auto', false
        ));
        watch('refresh-interval', () => this._restartWeatherTimer());
        watch('show-city-in-panel', () => this._updatePanelText());
        watch('visual-style', () => this._applyVisualStyle());
        watch('glass-opacity', () => this._applyVisualStyle());
    }

    _restartWeatherTimer() {
        if (this._weatherTimerId) GLib.source_remove(this._weatherTimerId);
        const sec = Math.max(30, this._settings.get_int('refresh-interval') || 60);
        this._weatherTimerId = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, sec, () => {
            this._fetchWeather(this._currentCity, true);
            return GLib.SOURCE_CONTINUE;
        });
    }

    _buildPanelButton() {
        const box = new St.BoxLayout({
            style_class: 'dw-panel-box',
            y_align: Clutter.ActorAlign.CENTER,
        });
        this._panelIcon = new St.Label({text: '⛅', style_class: 'dw-panel-icon', y_align: Clutter.ActorAlign.CENTER});
        this._panelLabel = new St.Label({text: '--°', style_class: 'dw-panel-label', y_align: Clutter.ActorAlign.CENTER});
        box.add_child(this._panelIcon);
        box.add_child(this._panelLabel);
        this.add_child(box);
    }

    _buildPopupCard() {
        const item = new PopupMenu.PopupBaseMenuItem({
            reactive: false, can_focus: false, style_class: 'dw-menu-item',
        });
        this._card = new St.BoxLayout({vertical: true, style_class: 'dw-card', x_expand: true});

        this._cityRow = new St.BoxLayout({
            style_class: 'dw-city-row', x_expand: true, y_align: Clutter.ActorAlign.CENTER,
        });
        this._cityLabel = new St.Label({
            text: 'Mendeteksi...', style_class: 'dw-city-name',
            x_expand: true, y_align: Clutter.ActorAlign.CENTER,
        });

        this._autoLocBtn = new St.Button({label: '⌖', style_class: 'dw-mini-btn', can_focus: true});
        this._autoLocBtn.connect('clicked', () => {
            this._searchEntry.set_text('');
            this._fetchWeather(this._settings.get_string('default-city').trim() || 'auto', false);
        });

        this._prefsBtn = new St.Button({label: '⚙', style_class: 'dw-mini-btn', can_focus: true});
        this._prefsBtn.connect('clicked', () => {
            this.menu.close();
            this._extension.openPreferences();
        });

        this._cityRow.add_child(this._cityLabel);
        this._cityRow.add_child(this._autoLocBtn);
        this._cityRow.add_child(this._prefsBtn);
        this._card.add_child(this._cityRow);

        const subRow = new St.BoxLayout({
            style_class: 'dw-sub-row', x_expand: true, y_align: Clutter.ActorAlign.CENTER,
        });
        this._clockLabel = new St.Label({
            text: '--:--:--', style_class: 'dw-clock',
            x_expand: true, y_align: Clutter.ActorAlign.CENTER,
        });
        this._timeBadge = new St.Label({
            text: 'Siang', style_class: 'dw-badge', y_align: Clutter.ActorAlign.CENTER,
        });
        subRow.add_child(this._clockLabel);
        subRow.add_child(this._timeBadge);
        this._card.add_child(subRow);

        const mainRow = new St.BoxLayout({
            style_class: 'dw-main-row', x_expand: true, y_align: Clutter.ActorAlign.CENTER,
        });
        this._stageContainer = new St.Bin({
            style_class: 'dw-stage',
            x_align: Clutter.ActorAlign.CENTER, y_align: Clutter.ActorAlign.CENTER,
        });
        this._drawingArea = new St.DrawingArea({width: 76, height: 76});
        this._drawingArea.connect('repaint', (area) => this._onRepaintWeather(area));
        this._stageContainer.set_child(this._drawingArea);

        const tempBox = new St.BoxLayout({
            vertical: true, style_class: 'dw-temp-box',
            x_expand: true, y_align: Clutter.ActorAlign.CENTER,
        });
        this._tempLabel = new St.Label({text: '--°', style_class: 'dw-temp', x_align: Clutter.ActorAlign.END});
        this._conditionLabel = new St.Label({text: 'Memuat...', style_class: 'dw-condition', x_align: Clutter.ActorAlign.END});
        tempBox.add_child(this._tempLabel);
        tempBox.add_child(this._conditionLabel);
        mainRow.add_child(this._stageContainer);
        mainRow.add_child(tempBox);
        this._card.add_child(mainRow);

        this._metaRow = new St.BoxLayout({style_class: 'dw-meta-row', x_expand: true});
        this._humidityLabel = new St.Label({text: 'Kelembapan: --', style_class: 'dw-meta-item', x_expand: true});
        this._windLabel = new St.Label({text: 'Angin: --', style_class: 'dw-meta-item', x_align: Clutter.ActorAlign.END});
        this._metaRow.add_child(this._humidityLabel);
        this._metaRow.add_child(this._windLabel);
        this._card.add_child(this._metaRow);

        const searchRow = new St.BoxLayout({style_class: 'dw-search-row', x_expand: true});
        this._searchEntry = new St.Entry({
            hint_text: 'Cari kota (Karawang, Depok...)',
            style_class: 'dw-entry', x_expand: true, can_focus: true,
        });
        this._searchEntry.clutter_text.connect('activate', () => this._triggerSearch());

        this._searchBtn = new St.Button({label: 'Cari', style_class: 'dw-search-btn', can_focus: true});
        this._searchBtn.connect('clicked', () => this._triggerSearch());
        searchRow.add_child(this._searchEntry);
        searchRow.add_child(this._searchBtn);
        this._card.add_child(searchRow);

        this._refreshBtn = new St.Button({
            label: 'Perbarui Cuaca', style_class: 'dw-refresh-btn',
            x_expand: true, can_focus: true,
        });
        this._refreshBtn.connect('clicked', () => this._fetchWeather(this._currentCity, false));
        this._card.add_child(this._refreshBtn);

        item.add_child(this._card);
        this.menu.addMenuItem(item);
    }

    // Inline style mengalahkan override tema PopupMenu GNOME Shell / Open Bar
    _applySurfacePalette({isDark, cardBg, cardBorder, cardRadius = 18, palette}) {
        const textMain = isDark ? '#f5f5f1' : '#141514';
        const textMuted = isDark ? '#d0d2cd' : '#4f514d';
        const rowBg = isDark ? 'rgba(255, 255, 255, 0.10)' : 'rgba(0, 0, 0, 0.06)';
        const rowBorder = isDark ? 'rgba(255, 255, 255, 0.16)' : 'rgba(0, 0, 0, 0.10)';
        const miniBg = isDark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(255, 255, 255, 0.85)';
        const miniBorder = isDark ? 'rgba(255, 255, 255, 0.22)' : 'rgba(0, 0, 0, 0.15)';
        const entryBg = isDark ? 'rgba(18, 20, 18, 0.72)' : 'rgba(255, 255, 255, 0.85)';
        const entryBorder = isDark ? 'rgba(255, 255, 255, 0.28)' : 'rgba(0, 0, 0, 0.20)';
        const hintColor = isDark ? '#aeb0ab' : '#61635e';

        this.menu.box.set_style('background-color: transparent; border: none; box-shadow: none; padding: 2px;');
        this._card.set_style(
            `background-color: ${cardBg}; border: 1px solid ${cardBorder}; border-radius: ${cardRadius}px; color: ${textMain};`
        );

        const rowStyle = `background-color: ${rowBg}; border: 1px solid ${rowBorder};`;
        this._cityRow.set_style(rowStyle);
        this._metaRow.set_style(rowStyle);

        for (const el of [this._cityLabel, this._tempLabel, this._humidityLabel, this._windLabel]) {
            el.set_style(`color: ${textMain};`);
        }
        this._clockLabel.set_style(`color: ${textMuted};`);
        this._conditionLabel.set_style(`color: ${textMuted};`);

        const miniStyle = `background-color: ${miniBg}; border: 1px solid ${miniBorder}; color: ${textMain};`;
        this._autoLocBtn.set_style(miniStyle);
        this._prefsBtn.set_style(miniStyle);

        this._searchEntry.set_style(
            `background-color: ${entryBg}; border: 1px solid ${entryBorder}; color: ${textMain}; caret-color: ${textMain};`
        );
        if (this._searchEntry.hint_actor) {
            this._searchEntry.hint_actor.set_style(`color: ${hintColor};`);
        }
        this._searchBtn.set_style(
            `background-color: ${entryBg}; border: 1px solid ${entryBorder}; color: ${textMain};`
        );

        this._stageContainer.set_style(`background-color: ${palette.stageBg}; border: 1px solid ${rowBorder};`);
        this._timeBadge.set_style(`background-color: ${palette.badgeBg}; color: ${palette.badgeColor};`);
        this._refreshBtn.set_style(`background-color: ${palette.btnBg}; color: ${palette.btnColor};`);
    }

    _applyVisualStyle() {
        const mode = this._settings.get_string('visual-style') || 'glass';
        const alpha = (Math.max(45, Math.min(96, this._settings.get_int('glass-opacity') || 82)) / 100).toFixed(2);
        const palette = getWeatherPalette(this._weather.iconType || 'partly_cloudy', Boolean(this._weather.isNight));
        this._palette = palette;

        if (mode === 'openbar' && this._openBarSettings) {
            const bg = readRgb(this._openBarSettings, 'mbgcolor', palette.bg);
            const bgAlpha = Math.max(0.5, Math.min(0.96, readNum(this._openBarSettings, 'mbgalpha', 0.85)));
            const border = readRgb(this._openBarSettings, 'mbcolor', palette.border);
            const borderAlpha = Math.max(0.25, Math.min(1.0, readNum(this._openBarSettings, 'mbalpha', 0.65)));
            const radius = Math.max(8, Math.min(26, Math.round(readNum(this._openBarSettings, 'mbradius', 18))));
            const isDark = (0.299 * bg[0] + 0.587 * bg[1] + 0.114 * bg[2]) < 130;

            this._applySurfacePalette({
                isDark,
                cardBg: `rgba(${bg[0]}, ${bg[1]}, ${bg[2]}, ${bgAlpha.toFixed(2)})`,
                cardBorder: `rgba(${border[0]}, ${border[1]}, ${border[2]}, ${borderAlpha.toFixed(2)})`,
                cardRadius: radius,
                palette,
            });
            return;
        }

        if (mode === 'solid') {
            this._applySurfacePalette({
                isDark: palette.isDark,
                cardBg: `rgb(${palette.bg.join(', ')})`,
                cardBorder: `rgb(${palette.border.join(', ')})`,
                palette,
            });
            return;
        }

        if (mode === 'glass-dark') {
            const darkBg = palette.isDark
                ? palette.bg
                : palette.bg.map((c) => Math.max(24, Math.round(c * 0.18)));
            this._applySurfacePalette({
                isDark: true,
                cardBg: `rgba(${darkBg.join(', ')}, ${alpha})`,
                cardBorder: 'rgba(255, 255, 255, 0.22)',
                palette,
            });
            return;
        }

        this._applySurfacePalette({
            isDark: palette.isDark,
            cardBg: `rgba(${palette.bg.join(', ')}, ${alpha})`,
            cardBorder: `rgba(${palette.border.join(', ')}, 0.85)`,
            palette,
        });
    }

    _triggerSearch() {
        const text = this._searchEntry.get_text().trim();
        if (text) {
            this._searchEntry.set_text('');
            this._fetchWeather(text, false);
        }
    }

    _updateClock() {
        try {
            const tz = GLib.TimeZone.new(this._timezone || 'Asia/Jakarta');
            const now = GLib.DateTime.new_now(tz);
            const label = TZ_LABELS[this._timezone] || '';
            const formatted = now.format('%a, %d %b • %H:%M:%S');
            this._clockLabel.set_text(label ? `${formatted} ${label}` : formatted);
        } catch {
            this._clockLabel.set_text(GLib.DateTime.new_now_local().format('%H:%M:%S'));
        }
    }

    _updatePanelText() {
        const temp = this._weather.temperature || '--°';
        const showCity = this._settings.get_boolean('show-city-in-panel');
        const city = this._weather.city || '';
        this._panelLabel.set_text(showCity && city ? `${temp} ${city}` : temp);
    }

    _fetchWeather(city, silent) {
        this._currentCity = city;
        if (!silent) this._refreshBtn.set_label('Memuat...');

        if (this._cancellable) this._cancellable.cancel();
        this._cancellable = new Gio.Cancellable();

        try {
            const proc = Gio.Subprocess.new(
                [this._binaryPath, city],
                Gio.SubprocessFlags.STDOUT_PIPE | Gio.SubprocessFlags.STDERR_PIPE
            );
            proc.communicate_utf8_async(null, this._cancellable, (src, res) => {
                try {
                    const [, stdout] = src.communicate_utf8_finish(res);
                    const line = (stdout || '').trim();
                    if (!line) throw new Error('Empty output');
                    this._applyWeatherData(JSON.parse(line), silent);
                } catch (e) {
                    if (e.matches?.(Gio.IOErrorEnum, Gio.IOErrorEnum.CANCELLED)) return;
                    if (!silent) this._refreshBtn.set_label('Coba Lagi');
                }
            });
        } catch {
            if (!silent) this._refreshBtn.set_label('Coba Lagi');
        }
    }

    _applyWeatherData(data, silent) {
        this._weather = data;
        const iconType = data.iconType || 'partly_cloudy';
        const isNight = Boolean(data.isNight);

        if (data.timezone && data.timezone !== 'auto') this._timezone = data.timezone;

        this._panelIcon.set_text(getPanelGlyph(iconType, isNight));
        this._updatePanelText();
        this._cityLabel.set_text(data.city || this._currentCity);
        this._timeBadge.set_text(isNight ? 'Malam' : 'Siang');
        this._tempLabel.set_text(data.temperature || '--°');
        this._conditionLabel.set_text(data.condition || 'Tidak diketahui');
        this._humidityLabel.set_text(`Kelembapan: ${data.humidity || '--'}`);
        this._windLabel.set_text(`Angin: ${data.windSpeed || '--'}`);

        this._applyVisualStyle();
        this._updateClock();
        this._drawingArea.queue_repaint();
        if (!silent) this._refreshBtn.set_label(data.ok ? 'Perbarui Cuaca' : 'Coba Lagi');
    }

    _startAnimationLoop() {
        if (this._animTimerId) return;
        this._animTimerId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 50, () => {
            const wind = Number(this._weather.windKmh) || 8;
            this._phase = (this._phase + 0.05 + Math.min(wind, 40) * 0.0025) % (Math.PI * 200);
            this._drawingArea.queue_repaint();
            return GLib.SOURCE_CONTINUE;
        });
    }

    _stopAnimationLoop() {
        if (this._animTimerId) {
            GLib.source_remove(this._animTimerId);
            this._animTimerId = null;
        }
    }

    _drawCloud(cr, cx, cy, s, fill, stroke) {
        cr.save();
        cr.translate(cx, cy);
        cr.scale(s, s);
        cr.newPath();
        cr.arc(-11, 4, 8, Math.PI * 0.5, Math.PI * 1.5);
        cr.arc(-3, -4, 10, Math.PI, Math.PI * 1.92);
        cr.arc(10, 0, 8.5, Math.PI * 1.35, Math.PI * 0.5);
        cr.closePath();
        cr.setSourceRGB(...fill);
        cr.fillPreserve();
        cr.setSourceRGB(...stroke);
        cr.setLineWidth(1.8 / s);
        cr.stroke();
        cr.restore();
    }

    _drawSun(cr, cx, cy, r, angle) {
        cr.save();
        cr.translate(cx, cy);
        cr.save();
        cr.rotate(angle);
        cr.setSourceRGB(0.83, 0.58, 0.09);
        cr.setLineWidth(2.4);
        cr.setLineCap(1);
        for (let i = 0; i < 8; i++) {
            const a = (i * Math.PI) / 4;
            cr.moveTo(Math.cos(a) * (r + 3.5), Math.sin(a) * (r + 3.5));
            cr.lineTo(Math.cos(a) * (r + 8.5), Math.sin(a) * (r + 8.5));
        }
        cr.stroke();
        cr.restore();

        cr.arc(0, 0, r, 0, Math.PI * 2);
        cr.setSourceRGB(0.94, 0.71, 0.16);
        cr.fillPreserve();
        cr.setSourceRGB(0.83, 0.58, 0.09);
        cr.setLineWidth(1.8);
        cr.stroke();
        cr.restore();
    }

    _drawMoon(cr, cx, cy, r, phase, cutoutRgb) {
        cr.save();
        cr.translate(cx, cy + Math.sin(phase * 0.9) * 2);
        cr.arc(0, 0, r, 0, Math.PI * 2);
        cr.setSourceRGB(0.92, 0.84, 0.55);
        cr.fill();

        cr.arc(r * 0.48, -r * 0.22, r * 0.86, 0, Math.PI * 2);
        cr.setSourceRGB(...cutoutRgb);
        cr.fill();

        cr.setSourceRGBA(0.96, 0.91, 0.71, 0.4 + 0.6 * Math.abs(Math.sin(phase * 1.1)));
        cr.arc(r + 6, -r * 0.6, 2.0, 0, Math.PI * 2);
        cr.fill();
        cr.setSourceRGBA(0.86, 0.82, 0.6, 0.35 + 0.65 * Math.abs(Math.cos(phase * 0.9)));
        cr.arc(r + 10, 2, 1.4, 0, Math.PI * 2);
        cr.fill();
        cr.restore();
    }

    _drawWind(cr, w, h, phase, isNight) {
        cr.save();
        cr.setSourceRGB(...(isNight ? [0.71, 0.72, 0.70] : [0.54, 0.55, 0.53]));
        cr.setLineWidth(1.8);
        cr.setLineCap(1);
        const o1 = ((phase * 18) % (w + 30)) - 20;
        const o2 = (((phase * 18) + 32) % (w + 30)) - 20;
        cr.moveTo(o1, h * 0.72);
        cr.lineTo(o1 + 18, h * 0.72);
        cr.moveTo(o2, h * 0.82);
        cr.lineTo(o2 + 14, h * 0.82);
        cr.stroke();
        cr.restore();
    }

    _onRepaintWeather(area) {
        const cr = area.get_context();
        const [w, h] = area.get_surface_size();
        const iconType = this._weather.iconType || 'partly_cloudy';
        const isNight = Boolean(this._weather.isNight);
        const t = this._phase;

        cr.setOperator(2);

        if (iconType === 'clear') {
            if (isNight) {
                this._drawMoon(cr, w * 0.46, h * 0.5, 16, t, this._palette.moonCutout || [0.137, 0.145, 0.137]);
            } else {
                this._drawSun(cr, w * 0.5, h * 0.5, 13.5 + Math.sin(t * 1.4) * 0.8, t * 0.25);
            }
        } else if (iconType === 'partly_cloudy') {
            if (isNight) {
                this._drawMoon(cr, w * 0.34, h * 0.34, 11, t, this._palette.moonCutout || [0.184, 0.196, 0.184]);
            } else {
                this._drawSun(cr, w * 0.34, h * 0.34, 9.5, t * 0.22);
            }
            const backFill = isNight ? [0.38, 0.39, 0.37] : [0.80, 0.80, 0.77];
            const frontFill = isNight ? [0.56, 0.57, 0.55] : [0.92, 0.92, 0.89];
            const frontStroke = isNight ? [0.41, 0.42, 0.40] : [0.64, 0.64, 0.61];
            this._drawCloud(cr, w * 0.62 - Math.sin(t * 0.55) * 5, h * 0.32, 0.55, backFill, backFill);
            this._drawCloud(cr, w * 0.52 + Math.sin(t * 0.8) * 6.5, h * 0.58, 0.95, frontFill, frontStroke);
        } else if (iconType === 'cloudy') {
            this._drawCloud(cr, w * 0.44 - Math.sin(t * 0.55) * 6, h * 0.38, 0.78, [0.48, 0.49, 0.47], [0.40, 0.41, 0.39]);
            this._drawCloud(cr, w * 0.52 + Math.sin(t * 0.75) * 6, h * 0.56, 1.0, [0.30, 0.31, 0.30], [0.21, 0.22, 0.21]);
        } else if (iconType === 'drizzle' || iconType === 'rain') {
            const heavy = iconType === 'rain';
            this._drawCloud(
                cr, w * 0.5 + Math.sin(t * 0.9) * 5, h * 0.39, 0.98,
                heavy ? [0.23, 0.24, 0.23] : [0.30, 0.31, 0.30], [0.15, 0.16, 0.15]
            );
            const drops = heavy ? 5 : 4;
            const speed = heavy ? 26 : 15;
            const dropLen = heavy ? 8 : 4.5;
            const slant = Math.min(5, (Number(this._weather.windKmh) || 8) * 0.18);

            cr.setSourceRGB(heavy ? 0.68 : 0.42, heavy ? 0.69 : 0.43, heavy ? 0.67 : 0.41);
            cr.setLineWidth(heavy ? 2.2 : 1.6);
            cr.setLineCap(1);
            for (let i = 0; i < drops; i++) {
                const x = 18 + i * (40 / (drops - 1));
                const y = 44 + ((t * speed + i * 7.5) % 20);
                if (y < h - 4) {
                    cr.moveTo(x, y);
                    cr.lineTo(x - slant * 0.45, y + dropLen);
                }
            }
            cr.stroke();
        } else if (iconType === 'thunder') {
            const flash = (t * 0.9) % 4.0;
            const flashing = flash > 3.1 && flash < 3.55;
            if (flashing) {
                cr.setSourceRGBA(0.96, 0.90, 0.65, 0.22);
                cr.rectangle(0, 0, w, h);
                cr.fill();
            }
            this._drawCloud(cr, w * 0.5 + Math.sin(t * 1.1) * 4.5, h * 0.36, 1.0, [0.14, 0.15, 0.14], [0.08, 0.08, 0.08]);

            cr.setSourceRGBA(0.94, 0.77, 0.10, flashing ? 1.0 : 0.22);
            cr.moveTo(w * 0.52, h * 0.46);
            cr.lineTo(w * 0.39, h * 0.66);
            cr.lineTo(w * 0.49, h * 0.66);
            cr.lineTo(w * 0.44, h * 0.87);
            cr.lineTo(w * 0.62, h * 0.60);
            cr.lineTo(w * 0.52, h * 0.60);
            cr.closePath();
            cr.fill();

            cr.setSourceRGB(0.62, 0.63, 0.61);
            cr.setLineWidth(2.0);
            cr.setLineCap(1);
            for (const x of [20, 56]) {
                const y = 44 + ((t * 25 + x) % 20);
                cr.moveTo(x, y);
                cr.lineTo(x - 2, y + 7);
            }
            cr.stroke();
        }

        if (this._weather.isWindy) this._drawWind(cr, w, h, t, isNight);
        cr.$dispose();
    }

    destroy() {
        this._stopAnimationLoop();
        if (this._clockTimerId) GLib.source_remove(this._clockTimerId);
        if (this._weatherTimerId) GLib.source_remove(this._weatherTimerId);
        if (this._cancellable) this._cancellable.cancel();
        if (this._openSignalId) this.menu.disconnect(this._openSignalId);
        for (const id of this._settingsSignals) this._settings.disconnect(id);
        if (this._openBarSettings && this._openBarSignalId) {
            this._openBarSettings.disconnect(this._openBarSignalId);
        }
        this._clockTimerId = this._weatherTimerId = this._cancellable = this._openSignalId = null;
        this._settingsSignals = [];
        this._openBarSettings = this._openBarSignalId = null;
        super.destroy();
    }
});

export default class DartWeatherExtension extends Extension {
    enable() {
        this._settings = this.getSettings();
        this._indicator = new DartWeatherIndicator(this);
        const pos = this._settings.get_string('panel-position') || 'right';
        Main.panel.addToStatusArea(this.uuid, this._indicator, pos === 'left' ? 1 : 0, pos);
        this._posSignalId = this._settings.connect('changed::panel-position', () => this._reposition());
    }

    _reposition() {
        if (!this._indicator) return;
        const pos = this._settings.get_string('panel-position') || 'right';
        const container = this._indicator.container;
        const parent = container.get_parent();
        const target = pos === 'left'
            ? Main.panel._leftBox
            : pos === 'center' ? Main.panel._centerBox : Main.panel._rightBox;
        if (parent === target) return;
        if (parent) parent.remove_child(container);
        target.insert_child_at_index(container, pos === 'right' ? 0 : target.get_n_children());
    }

    disable() {
        if (this._settings && this._posSignalId) this._settings.disconnect(this._posSignalId);
        if (this._indicator) this._indicator.destroy();
        this._posSignalId = this._indicator = this._settings = null;
    }
}
