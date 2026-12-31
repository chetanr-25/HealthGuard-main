"use client"

import { Shield } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"

function ComingSoonBadge() {
  return (
    <Badge variant="secondary" className="text-[11px] font-medium">
      Coming soon
    </Badge>
  )
}

export function PrivacySecuritySettings() {
  return (
    <div className="space-y-8">
      {/* Data Privacy */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <CardTitle>Data Privacy</CardTitle>
          <ComingSoonBadge />
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                id="usage-data"
                checked={false}
                readOnly
                disabled
                className="w-4 h-4 cursor-not-allowed"
              />
              <label htmlFor="usage-data" className="text-sm text-muted-foreground">
                Share anonymous usage data
              </label>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                id="research-data"
                checked={false}
                readOnly
                disabled
                className="w-4 h-4 cursor-not-allowed"
              />
              <label htmlFor="research-data" className="text-sm text-muted-foreground">
                Share health data for research
              </label>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                id="personalized"
                checked={false}
                readOnly
                disabled
                className="w-4 h-4 cursor-not-allowed"
              />
              <label htmlFor="personalized" className="text-sm text-muted-foreground">
                Personalized recommendations
              </label>
            </div>
          </div>

          <div className="border-t border-border pt-4">
            <h3 className="font-medium mb-3 text-muted-foreground">Who can see my data?</h3>
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <input
                  type="radio"
                  id="only-me"
                  name="visibility"
                  value="only-me"
                  checked={true}
                  readOnly
                  disabled
                  className="w-4 h-4 cursor-not-allowed"
                />
                <label htmlFor="only-me" className="text-sm text-muted-foreground">
                  Only me
                </label>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="radio"
                  id="me-providers"
                  name="visibility"
                  value="me-providers"
                  checked={false}
                  readOnly
                  disabled
                  className="w-4 h-4 cursor-not-allowed"
                />
                <label htmlFor="me-providers" className="text-sm text-muted-foreground">
                  Me and my healthcare providers
                </label>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="radio"
                  id="me-all"
                  name="visibility"
                  value="me-all"
                  checked={false}
                  readOnly
                  disabled
                  className="w-4 h-4 cursor-not-allowed"
                />
                <label htmlFor="me-all" className="text-sm text-muted-foreground">
                  Me, healthcare providers, and emergency contacts
                </label>
              </div>
            </div>
          </div>

          <div className="border-t border-border pt-4">
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">
                Share health summary with partner
              </span>
              <input
                type="checkbox"
                checked={false}
                readOnly
                disabled
                className="w-4 h-4 cursor-not-allowed"
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* App Lock & Security */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <CardTitle>App Lock & Security</CardTitle>
          <ComingSoonBadge />
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between">
            <span className="font-medium text-muted-foreground">Enable App Lock</span>
            <input
              type="checkbox"
              checked={false}
              readOnly
              disabled
              className="w-4 h-4 cursor-not-allowed"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-muted-foreground mb-2">
              Lock Method
            </label>
            <div className="space-y-2">
              {[
                { value: "pin", label: "PIN (4-6 digits)" },
                { value: "fingerprint", label: "Fingerprint" },
                { value: "face", label: "Face ID" },
                { value: "device", label: "Device Lock" },
              ].map((method) => (
                <div key={method.value} className="flex items-center gap-2">
                  <input
                    type="radio"
                    id={`lock-${method.value}`}
                    name="lock-method"
                    value={method.value}
                    checked={false}
                    readOnly
                    disabled
                    className="w-4 h-4 cursor-not-allowed"
                  />
                  <label htmlFor={`lock-${method.value}`} className="text-sm text-muted-foreground">
                    {method.label}
                  </label>
                </div>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-muted-foreground mb-2">
              Auto-lock After
            </label>
            <Select value="5-min" disabled>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="immediately">Immediately</SelectItem>
                <SelectItem value="1-min">1 minute</SelectItem>
                <SelectItem value="5-min">5 minutes</SelectItem>
                <SelectItem value="15-min">15 minutes</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <Button variant="outline" className="w-full bg-transparent" disabled>
            Set up Lock
          </Button>

          <div className="border-t border-border pt-4">
            <h3 className="font-medium mb-3 text-muted-foreground">Biometric Authentication</h3>
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Use fingerprint</span>
                <input
                  type="checkbox"
                  checked={false}
                  readOnly
                  disabled
                  className="w-4 h-4 cursor-not-allowed"
                />
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Use face recognition</span>
                <input
                  type="checkbox"
                  checked={false}
                  readOnly
                  disabled
                  className="w-4 h-4 cursor-not-allowed"
                />
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Session Management */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <CardTitle>Session Management</CardTitle>
          <ComingSoonBadge />
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-sm text-muted-foreground">Stay signed in</span>
            <input
              type="checkbox"
              checked={false}
              readOnly
              disabled
              className="w-4 h-4 cursor-not-allowed"
            />
          </div>

          <div className="flex items-center justify-between">
            <span className="text-sm text-muted-foreground">
              Require authentication for sensitive actions
            </span>
            <input
              type="checkbox"
              checked={false}
              readOnly
              disabled
              className="w-4 h-4 cursor-not-allowed"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-muted-foreground mb-2">
              Auto logout after inactivity
            </label>
            <Select value="1-hr" disabled>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="30-min">30 minutes</SelectItem>
                <SelectItem value="1-hr">1 hour</SelectItem>
                <SelectItem value="4-hrs">4 hours</SelectItem>
                <SelectItem value="never">Never</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* Data Protection */}
      <Card className="border-success/20 bg-success/5">
        <CardContent className="pt-6">
          <div className="flex items-center gap-3">
            <Shield className="h-5 w-5 text-success shrink-0" />
            <div>
              <p className="font-medium text-success">Your data is protected</p>
              <p className="text-xs text-muted-foreground">
                HealthGuard uses HTTPS encryption in transit and database-level access controls to
                help protect your health information.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="flex items-center justify-center gap-2">
        <Button className="flex-1" disabled>
          Save Changes
        </Button>
        <ComingSoonBadge />
      </div>
    </div>
  )
}
